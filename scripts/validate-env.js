#!/usr/bin/env node
/**
 * Environment validator for CI/deploy.
 * Fails the process if critical secrets are missing or placeholder values are present.
 */

const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

function loadEnvFile(fileName, loadedKeys) {
  const filePath = path.join(process.cwd(), fileName);
  if (!fs.existsSync(filePath)) return;
  const parsed = dotenv.parse(fs.readFileSync(filePath));
  for (const [key, value] of Object.entries(parsed)) {
    if (process.env[key] === undefined || loadedKeys.has(key)) {
      process.env[key] = value;
      loadedKeys.add(key);
    }
  }
}

const loadedKeys = new Set();
loadEnvFile(".env", loadedKeys);
loadEnvFile(".env.local", loadedKeys);

const REQUIRED_ALWAYS = [
  "NEXTAUTH_SECRET",
  "NEXTAUTH_URL",
  "NEXT_PUBLIC_BASE_URL",
  "ADMIN_API_TOKEN",
  "CRON_SECRET",
  "DATABASE_URL",
  "TOKEN_ENCRYPTION_KEY",
  "PUBLIC_API_TOKEN",
];

// Required for rate limiting in production
const REQUIRED_RATE_LIMIT = [
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
];

// Required for payments
const REQUIRED_PAYMENTS = [
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
];

// Required for AI services
const REQUIRED_AI = [
  "ANTHROPIC_API_KEY",
];

// Recommended for production monitoring
const RECOMMENDED_PRODUCTION = [
  "SENTRY_DSN",
];

const REQUIRED_PUSH = ["NEXT_PUBLIC_VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"];
const REQUIRED_PRODUCTION = ["NEXTAUTH_COOKIE_DOMAIN"];

function isMissing(name) {
  const val = process.env[name];
  if (!val) return true;
  const trimmed = String(val).trim();
  if (!trimmed) return true;
  if (trimmed.toLowerCase() === "replace_me") return true;
  return false;
}

function checkEmailProvider() {
  const provider = (process.env.EMAIL_PROVIDER || "none").toLowerCase();
  if (provider === "none") return null; // email disabled
  if (provider === "resend") {
    return isMissing("RESEND_API_KEY") ? "RESEND_API_KEY" : null;
  }
  // Only "resend" is wired in src/lib/email/providers/index.ts.
  // SendGrid/Nodemailer hooks are stubbed for future expansion.
  return `Unknown EMAIL_PROVIDER: ${provider} (only "resend" is currently supported)`;
}

function main() {
  const isProduction = process.env.NODE_ENV === "production";

  const missing = REQUIRED_ALWAYS.filter(isMissing);
  const pushMissing = REQUIRED_PUSH.filter(isMissing);
  const requirePush =
    isProduction ||
    process.env.ENABLE_WEB_PUSH === "true" ||
    process.env.PUSH_NOTIFICATIONS_ENABLED === "true";
  const missingPush = requirePush ? pushMissing : [];
  const emailError = checkEmailProvider();
  const missingProduction = isProduction ? REQUIRED_PRODUCTION.filter(isMissing) : [];

  // Production-specific checks
  const missingRateLimit = isProduction ? REQUIRED_RATE_LIMIT.filter(isMissing) : [];
  const missingPayments = isProduction ? REQUIRED_PAYMENTS.filter(isMissing) : [];
  const missingAI = isProduction ? REQUIRED_AI.filter(isMissing) : [];
  const missingRecommended = isProduction ? RECOMMENDED_PRODUCTION.filter(isMissing) : [];

  const problems = [];
  const warnings = [];

  const metricsPrimaryMissing = isMissing("PUBLIC_METRICS_TOKEN");
  const metricsLegacyMissing = isMissing("METRICS_TOKEN");
  if (metricsPrimaryMissing && metricsLegacyMissing) {
    problems.push("Missing required: PUBLIC_METRICS_TOKEN");
  }
  if (metricsPrimaryMissing && !metricsLegacyMissing) {
    warnings.push("METRICS_TOKEN is deprecated; use PUBLIC_METRICS_TOKEN");
  }

  if (process.env.PUBLIC_API_TOKEN && isMissing("NEXT_PUBLIC_API_TOKEN")) {
    warnings.push("NEXT_PUBLIC_API_TOKEN is missing; browser requests to protected endpoints may fail");
  }
  if (!metricsPrimaryMissing && isMissing("NEXT_PUBLIC_PUBLIC_METRICS_TOKEN")) {
    warnings.push("NEXT_PUBLIC_PUBLIC_METRICS_TOKEN is missing; browser metrics requests may fail");
  }
  if (!requirePush && pushMissing.length) {
    warnings.push(`Push keys missing: ${pushMissing.join(", ")}`);
  }
  // Email sign-in code: AUTH_EMAIL_CODE=on only takes effect with a Resend key + sender.
  if (String(process.env.AUTH_EMAIL_CODE || "").trim().toLowerCase() === "on") {
    const missingEmailCode = ["RESEND_API_KEY", "AUTH_EMAIL_FROM"].filter(isMissing);
    if (missingEmailCode.length) {
      warnings.push(
        `AUTH_EMAIL_CODE=on but ${missingEmailCode.join(", ")} missing; email sign-in stays off`
      );
    }
  }

  if (missing.length) problems.push(`Missing required: ${missing.join(", ")}`);
  if (missingPush.length) problems.push(`Push keys missing: ${missingPush.join(", ")}`);
  if (emailError) problems.push(`Email config: ${emailError}`);
  if (missingProduction.length) problems.push(`Missing required for production: ${missingProduction.join(", ")}`);

  // Production-only errors
  if (missingRateLimit.length) problems.push(`Rate limit config missing: ${missingRateLimit.join(", ")}`);
  if (missingPayments.length) problems.push(`Payment config missing: ${missingPayments.join(", ")}`);
  if (missingAI.length) problems.push(`AI service config missing: ${missingAI.join(", ")}`);

  // Warnings (non-blocking)
  if (missingRecommended.length) {
    warnings.push(`Recommended for production: ${missingRecommended.join(", ")}`);
  }

  // Validate NEXTAUTH_SECRET length
  const authSecret = process.env.NEXTAUTH_SECRET;
  if (authSecret && authSecret.length < 32) {
    problems.push("NEXTAUTH_SECRET must be at least 32 characters");
  }

  // Validate NEXTAUTH_URL format and https in production
  const nextAuthUrl = process.env.NEXTAUTH_URL;
  let nextAuthHost = null;
  if (nextAuthUrl) {
    try {
      const parsed = new URL(nextAuthUrl);
      nextAuthHost = parsed.hostname.toLowerCase();
      if (isProduction && parsed.protocol !== "https:") {
        problems.push("NEXTAUTH_URL must use https in production");
      }
    } catch {
      problems.push("NEXTAUTH_URL must be a valid URL");
    }
  }

  // Validate NEXT_PUBLIC_BASE_URL matches NEXTAUTH_URL host in production
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL;
  if (isProduction && nextAuthUrl && baseUrl) {
    try {
      const baseHost = new URL(baseUrl).hostname.toLowerCase();
      if (nextAuthHost && baseHost !== nextAuthHost) {
        problems.push("NEXT_PUBLIC_BASE_URL must match NEXTAUTH_URL host in production");
      }
    } catch {
      problems.push("NEXT_PUBLIC_BASE_URL must be a valid URL");
    }
  }

  // Validate cookie domain for cross-subdomain sessions in production
  const cookieDomain = process.env.NEXTAUTH_COOKIE_DOMAIN;
  if (isProduction && cookieDomain) {
    if (!cookieDomain.startsWith(".")) {
      problems.push("NEXTAUTH_COOKIE_DOMAIN must start with a leading dot (e.g. .example.com)");
    } else if (nextAuthHost && !nextAuthHost.endsWith(cookieDomain.slice(1))) {
      problems.push("NEXTAUTH_COOKIE_DOMAIN must match NEXTAUTH_URL host");
    }
  }

  // Validate TOKEN_ENCRYPTION_KEY length (32 bytes min; accept base64 or utf-8)
  const tokenKey = process.env.TOKEN_ENCRYPTION_KEY || "";
  if (tokenKey && tokenKey.length < 32) {
    problems.push("TOKEN_ENCRYPTION_KEY must be at least 32 characters or a 32-byte base64 string");
  }

  // Validate Stripe key format
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (stripeKey && !stripeKey.startsWith("sk_")) {
    problems.push("STRIPE_SECRET_KEY must start with 'sk_'");
  }

  // Print warnings
  if (warnings.length) {
    console.warn("[env:check] WARNINGS");
    for (const w of warnings) console.warn(" ⚠", w);
  }

  if (problems.length) {
    console.error("[env:check] FAILED");
    for (const p of problems) console.error(" ✗", p);
    process.exit(1);
  }

  console.warn("[env:check] OK");
  process.exit(0);
}

main();
