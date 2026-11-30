import { PUBLIC_CONTACT_EMAIL, PUBLIC_CONTACT_HREF, PUBLIC_OPERATOR_NAME, PUBLIC_OPERATOR_NAME_EN } from "@/lib/site-config";

/** One owner-confirmed party across service, sale, payment and privacy notices. */
export function CompanyDisclosure({ en }: { en: boolean }) {
  return <p className="text-sm leading-7">
    {en ? `QiaoShen is operated by ${PUBLIC_OPERATOR_NAME_EN} (HK MiniJungle), the seller and payee for the Exam Season Pass and the party responsible for account, answer and photograph data. For service and privacy inquiries, contact `
      : `桥申由${PUBLIC_OPERATOR_NAME}（${PUBLIC_OPERATOR_NAME_EN}）运营并提供付费服务。该公司为考季卡销售及收款主体，并负责账号、作答和照片数据的管理。服务及隐私事务联系方式：`}
    <a className="underline" href={PUBLIC_CONTACT_HREF}>{PUBLIC_CONTACT_EMAIL}</a>{en ? "." : "。"}
  </p>;
}
