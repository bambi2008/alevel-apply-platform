import { Link } from "@/i18n/navigation";
import { CompanyDisclosure } from "@/components/company-disclosure";

type Status = {
  id: string; status: "pending" | "paid" | "failed" | "closed"; amountFen: number;
  membershipEndsAt: string | null;
};

/** Read-only historical order view. There is no payment polling or recovery. */
export function PaymentStatus({ initial: order, en }: { initial: Status; en: boolean }) {
  const expiry = order.membershipEndsAt
    ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(order.membershipEndsAt))
    : null;
  const labels = en ? { pending: "Pending", paid: "Paid", failed: "Failed", closed: "Closed" }
    : { pending: "待处理", paid: "已支付", failed: "未完成", closed: "已关闭" };
  return <section className="mx-auto max-w-2xl px-5 py-12">
    <h1 className="text-3xl font-semibold">{en ? "Historical order" : "历史订单"}</h1>
    <p className="mt-4 text-lg">{labels[order.status]}</p>
    <p className="mt-3 text-sm">¥{order.amountFen / 100}</p>
    {expiry && <p className="mt-3 text-sm">{en ? `Recorded access expiry: ${expiry} (Beijing time).` : `记录的权益到期时间：${expiry}（北京时间）。`}</p>}
    <p role="status" className="mt-4 text-sm">{en ? "This record is read-only. Payments are not enabled and purchases are currently unavailable." : "本页只供查看历史记录。支付尚未开通，暂不可购买。"}</p>
    <div className="mt-6"><CompanyDisclosure en={en} /></div>
    <Link href="/account" className="mt-5 inline-block text-sm underline">{en ? "Back to account" : "返回账号设置"}</Link>
  </section>;
}
