const assert=require('assert'),{interpret,reply}=require('../web/agent.js');
const p=[{id:1,name:'শার্ট',active:true,stock:3,price_paisa:45050}],s={metrics:{monthly_paid_paisa:90100,monthly_paid_orders:1,pending_orders:2,old_pending:1,product_count:1,stock_units:3,low_stock:p,demand:[{id:1,name:'শার্ট',stock:3,history_sufficient:false}]}};
const f=x=>'৳'+(x/100),n=x=>String(x);
assert.equal(interpret('এই মাসের বিক্রি',p).kind,'sales');assert(reply(interpret('এই মাসের বিক্রি',p),s,f,n).includes('৳901'));
assert.equal(interpret('পেন্ডিং অর্ডার',p).kind,'pending');assert.equal(interpret('কম স্টক',p).kind,'stock');assert(reply(interpret('রিস্টক',p),s,f,n).includes('পর্যাপ্ত বিক্রির ইতিহাস নেই'));
let i=interpret('অর্ডার: উদাহরণ | শার্ট | ২',p);assert.equal(i.kind,'draft');assert.equal(i.qty,2);assert(reply(i,s,f,n).includes('৳901'));assert.equal(interpret('অর্ডার: উদাহরণ | শার্ট | ৫',p).kind,'error');assert.equal(interpret('অর্ডার: উদাহরণ | নেই | ১',p).kind,'error');
assert.equal(interpret('ফেসবুকে পোস্ট পাঠাও',p).kind,'help');console.log('PASS: Bengali sales, stock, pending, restock, exact product draft, Bangla qty, unsafe commands ignored');
