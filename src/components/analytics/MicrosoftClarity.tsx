"use client";

import Script from "next/script";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useConsent } from "@/contexts/ConsentContext";
import { isAdminPath } from "./isAdminPath";

type WindowWithClarity = Window & { clarity?: (...args: unknown[]) => void };

const CLARITY_ID_RE = /^[a-z0-9]+$/i;

export function MicrosoftClarity({ clarityId, nonce }: { clarityId: string; nonce?: string }) {
  const { status } = useConsent();
  const consentGranted = status === "granted";
  const pathname = usePathname();
  const onAdmin = isAdminPath(pathname);

  // 세션 리플레이는 어드민 화면(고객 이메일·이름·결제 내역)을 녹화하면 안 된다.
  // 공개 페이지에서 이미 로드된 뒤 클라이언트 내비게이션으로 /admin 에 들어오면
  // 녹화를 멈춘다(어드민 레이아웃의 data-clarity-mask 는 2차 방어).
  useEffect(() => {
    if (!onAdmin || typeof window === "undefined") {return;}
    (window as WindowWithClarity).clarity?.("stop");
  }, [onAdmin]);

  if (onAdmin) {return null;}
  if (!clarityId || !consentGranted || !CLARITY_ID_RE.test(clarityId)) {return null;}

  return (
    <Script
      id="microsoft-clarity"
      strategy="afterInteractive"
      nonce={nonce}
      dangerouslySetInnerHTML={{
        __html: `
          (function(c,l,a,r,i,t,y){
            c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
            t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
            y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
          })(window, document, "clarity", "script", "${clarityId}");
        `,
      }}
    />
  );
}
