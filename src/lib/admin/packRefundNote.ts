import { PACK_REFUND_REASON_LABEL, type PackRefund } from '@/lib/admin/packRefunds'

/** 어드민 화면에 보일 환불 설명 — 누가 했는지, 아직 확인 중인지. */
export function packRefundNote({ reason, open }: Pick<PackRefund, 'reason' | 'open'>): string {
  const label = PACK_REFUND_REASON_LABEL[reason]
  return open ? `${label}, 돈이 나갔는지 확인 중` : label
}
