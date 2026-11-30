/** @param {Record<string,string|undefined>} env */
export function stripeConfiguration(env=process.env) {
  const live=env.STRIPE_MODE==="live";
  const mode=live?"live":"test";
  const secretKey=env.STRIPE_SECRET_KEY??"";
  const webhookSecret=env.STRIPE_WEBHOOK_SECRET??"";
  const accountId=env.STRIPE_ACCOUNT_ID??"";
  const configured=["test","live"].includes(env.STRIPE_MODE??"")
    &&new RegExp(`^(sk|rk)_${mode}_[A-Za-z0-9]{10,}$`).test(secretKey)
    &&/^whsec_[A-Za-z0-9]{10,}$/.test(webhookSecret)&&/^acct_[A-Za-z0-9]+$/.test(accountId);
  return {live,mode,secretKey,webhookSecret,accountId,configured};
}

/** Test cards must never grant access in the public production database.
 * @param {Record<string,string|undefined>} env */
export function checkoutEnabled(env=process.env) {
  const config=stripeConfiguration(env);
  if(env.PAYMENTS_ENABLED!=="true"||!config.configured)return false;
  if(!config.live&&env.NODE_ENV==="production") {
    try{if(new URL(env.APP_ORIGIN??"").hostname!=="beta.qiaoshenedu.com")return false;}
    catch{return false;}
  }
  return true;
}
