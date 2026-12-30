// The server calculates preview finance. These types project only the private
// owner report's documented fields; malformed/missing data is not a zero cost.
export type Period=7|30|90;
export const financePeriods:readonly Period[]=[7,30,90];
export const categories={rent:'ভাড়া',shipping:'ডেলিভারি',marketing:'মার্কেটিং',salary:'বেতন',utilities:'বিদ্যুৎ ও সেবা',other:'অন্যান্য'} as const;
export type Category=keyof typeof categories;
type R=Record<string,unknown>;
const rec=(v:unknown):R|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as R:null;
const str=(v:unknown)=>typeof v==='string'?v:'';
const num=(v:unknown)=>typeof v==='number'||typeof v==='string'&&v.trim()!==''?Number(v):NaN;
const integer=(v:unknown,min:number,max=Number.MAX_SAFE_INTEGER)=>{const n=num(v);return Number.isSafeInteger(n)&&n>=min&&n<=max?n:null};
function amount(v:unknown,min=0,max=Number.MAX_SAFE_INTEGER/100):number|null{
 const n=num(v);if(!Number.isFinite(n)||n<min||n>max)return null;
 const cents=Math.round(n*100);return Number.isSafeInteger(cents)&&Math.abs(n-cents/100)<=1e-7?n:null;
}
const cents=(n:number)=>Math.round(n*100);
const date=(v:unknown)=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const n=Date.parse(v+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===v?n:null};
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)?v:null;
export function financePeriod(v:unknown):Period|null{const n=num(v);return n===7||n===30||n===90?n:null}
export type FinanceProduct={id:number;title:string;selling_price:number;unit_cost:number|null;revision:number};
export type ExpenseRow={id:string;expense_date:string;category:Category;description:string;amount:number;voided:boolean};
export type FinanceReport={
 days:Period;from:string;to:string;net_sales:number;delivery_fees:number;known_cogs:number;expenses:number;missing_cost_lines:number;missing_cost_units:number;paid_orders:number;undated_paid:number;return_orders:number;refunds_recorded:number;pending_refunds:number;expense_count:number;net_result:number|null;products:FinanceProduct[];expense_rows:ExpenseRow[];
};
export function decodeFinance(input:unknown,days:Period):FinanceReport|null{
 const x=rec(input);if(!x||x.days!==days||!Array.isArray(x.products)||!Array.isArray(x.expense_rows))return null;
 const from=str(x.from),to=str(x.to),first=date(from),last=date(to);
 if(first===null||last===null||last-first!==(days-1)*86400000)return null;
 const net_sales=amount(x.net_sales),delivery_fees=amount(x.delivery_fees),known_cogs=amount(x.known_cogs),expenses=amount(x.expenses),refunds_recorded=amount(x.refunds_recorded),pending_refunds=amount(x.pending_refunds);
 const missing_cost_lines=integer(x.missing_cost_lines,0),missing_cost_units=integer(x.missing_cost_units,0),paid_orders=integer(x.paid_orders,0),undated_paid=integer(x.undated_paid,0),return_orders=integer(x.return_orders,0),expense_count=integer(x.expense_count,0);
 const net_result=x.net_result===null?null:amount(x.net_result,-Number.MAX_SAFE_INTEGER/100);
 if(net_sales===null||delivery_fees===null||known_cogs===null||expenses===null||refunds_recorded===null||pending_refunds===null||missing_cost_lines===null||missing_cost_units===null||paid_orders===null||undated_paid===null||return_orders===null||expense_count===null||x.net_result!==null&&net_result===null)return null;
 const incomplete=missing_cost_lines>0||undated_paid>0||return_orders>0;
 if(incomplete?net_result!==null:net_result===null||cents(net_result)!==cents(net_sales)+cents(delivery_fees)-cents(known_cogs)-cents(expenses))return null;
 if((missing_cost_lines===0)!==(missing_cost_units===0)||missing_cost_lines>missing_cost_units)return null;
 const products:FinanceProduct[]=[],ids=new Set<number>();
 for(const raw of x.products as unknown[]){
  const p=rec(raw),id=integer(p?.id,1,2147483647),revision=integer(p?.revision,0,2147483647),selling_price=amount(p?.selling_price,1,100000000),title=str(p?.title),unit_cost=p?.unit_cost===null?null:amount(p?.unit_cost,0,100000000);
  if(!p||id===null||revision===null||selling_price===null||!title||p.unit_cost!==null&&unit_cost===null||revision===0&&unit_cost!==null||ids.has(id))return null;
  ids.add(id);products.push({id,title,selling_price,unit_cost,revision});
 }
 if(x.expense_rows.length!==Math.min(expense_count,100))return null;
 const expense_rows:ExpenseRow[]=[],expenseIds=new Set<string>();
 for(const raw of x.expense_rows as unknown[]){
  const e=rec(raw),id=uuid(e?.id),expense_date=str(e?.expense_date),at=date(expense_date),category=str(e?.category),description=str(e?.description),value=amount(e?.amount,0.01,100000000);
  if(!e||id===null||at===null||at<first||at>last||!Object.hasOwn(categories,category)||!description.trim()||Array.from(description).length>160||value===null||typeof e.voided!=='boolean'||expenseIds.has(id))return null;
  expenseIds.add(id);expense_rows.push({id,expense_date,category:category as Category,description,amount:value,voided:e.voided});
 }
 return {days,from,to,net_sales,delivery_fees,known_cogs,expenses,missing_cost_lines,missing_cost_units,paid_orders,undated_paid,return_orders,refunds_recorded,pending_refunds,expense_count,net_result,products,expense_rows};
}
const rawDecimal=(v:FormDataEntryValue|null,min:number)=>{const raw=str(v).trim();return /^(?:\d+)(?:\.\d{1,2})?$/.test(raw)?amount(raw,min,100000000):null};
export type CostRequest={p_product:number;p_revision:number;p_cost:number|null};
export function costRequest(report:FinanceReport,id:unknown,revision:unknown,data:FormData,clear:boolean):{request:CostRequest;previous:FinanceProduct}{
 const p=report.products.find(x=>String(x.id)===id&&String(x.revision)===revision),cost=clear?null:rawDecimal(data.get('cost'),0);
 if(!p||clear&&p.unit_cost===null||!clear&&cost===null)throw Error('সঠিক ক্রয়মূল্য নির্বাচন করুন।');
 return {request:{p_product:p.id,p_revision:p.revision,p_cost:cost},previous:p};
}
export function costReceipt(v:unknown,p:CostRequest,previous:FinanceProduct):boolean{
 const x=rec(v),cost=x?.unit_cost===null?null:amount(x?.unit_cost,0,100000000),expected=p.p_revision===0||previous.unit_cost!==p.p_cost?p.p_revision+1:p.p_revision;
 return !!x&&integer(x.product_id,1,2147483647)===p.p_product&&integer(x.revision,1,2147483647)===expected&&cost===p.p_cost&&(p.p_cost!==null||x.unit_cost===null);
}
export type ExpenseRequest={p_date:string;p_category:Category;p_description:string;p_amount:number};
export function expenseRequest(report:FinanceReport,data:FormData):ExpenseRequest{
 const p_date=str(data.get('date')),at=date(p_date),p_category=str(data.get('category')),p_description=str(data.get('description')).trim(),p_amount=rawDecimal(data.get('amount'),0.01);
 if(at===null||p_date<'2000-01-01'||p_date<report.from||p_date>report.to||!Object.hasOwn(categories,p_category)||!p_description||p_description.length>160||p_amount===null)throw Error('খরচের তথ্য সঠিক নয়।');
 return {p_date,p_category:p_category as Category,p_description,p_amount};
}
export function expenseReceipt(v:unknown,key:string):boolean{return uuid(rec(v)?.id)===key}
export function expenseVoidReceipt(v:unknown,id:string):boolean{const x=rec(v);return uuid(x?.id)===id&&x?.voided===true}
