// The deployment is the trust boundary. Only explicitly provisioned,
// separately authenticated Market-compatible projects may be listed here.
// Never build descriptors from URL parameters, local storage, or user input.
// A second connector requires its own verified admin + backend migration set.
export const STORE_CONNECTORS = Object.freeze([
 Object.freeze({
  id:'market',
  label:'SalesSathi Market',
  website:'https://salessathi-commerce-lab.imtiazahmedoyon.workers.dev/',
  base:'https://frbikbjrecggtztnohrg.supabase.co',
  key:'sb_publishable_8HcmGwuG3Eflnc5spTRh9Q_9lxGkp-A',
  ownerAI:true
 })
]);
