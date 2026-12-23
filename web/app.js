
const $=id=>document.getElementById(id);
const seed={products:[{id:1,name:'ক্যানভাস টোট ব্যাগ',icon:'👜',price:650,stock:12},{id:2,name:'কটন টি-শার্ট',icon:'👕',price:850,stock:8},{id:3,name:'গিফট বক্স',icon:'🎁',price:450,stock:5}],orders:[{id:101,customer:'নাফি',product:1,label:'ক্যানভাস টোট ব্যাগ',qty:2,price:650,status:'confirmed',paid:true},{id:102,customer:'মেহজাবিন',product:2,label:'কটন টি-শার্ট',qty:1,price:850,status:'pending',paid:false}],chats:{}};
const key='sales-sathi-web-demo-v1';
let state=structuredClone(seed);try{let stored=JSON.parse(localStorage.getItem(key));if(stored&&Array.isArray(stored.products)&&Array.isArray(stored.orders)&&stored.chats)state=stored}catch{}
const save=()=>{try{localStorage.setItem(key,JSON.stringify(state));return true}catch{return false}};
const e=v=>String(v).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const bn=new Intl.NumberFormat('bn-BD');const num=n=>bn.format(n);const money=n=>'৳'+num(n);
const status={pending:'অপেক্ষায়',confirmed:'নিশ্চিত',cancelled:'বাতিল'};
const titles={home:'বিক্রির সারাংশ',products:'পণ্য ও স্টক',orders:'অর্ডার',inbox:'ইনবক্স'};
const channels=['WhatsApp','Messenger','Instagram'];const people={WhatsApp:'নাফি',Messenger:'মেহজাবিন',Instagram:'সাদিয়া'};
let page='home',channel='WhatsApp',opened=false,editing=null;
const note=msg=>$('message').textContent=msg;
const write=(msg)=>{const ok=save();render();note(ok?msg:msg+' ব্রাউজারে সেভ করা যায়নি।')};
function transition(o,p,action){
 if(!o)return 'অর্ডার পাওয়া যায়নি।';
 if(action==='confirm'&&o.status==='pending'){if(!p||p.stock<o.qty)return 'পর্যাপ্ত স্টক নেই।';p.stock-=o.qty;o.status='confirmed';return 'অর্ডার নিশ্চিত হয়েছে।'}
 if(action==='paid'&&o.status==='confirmed'&&!o.paid){o.paid=true;return 'পেমেন্ট পাওয়া হিসেবে নথিভুক্ত হয়েছে।'}
 if(action==='cancel'&&o.status!=='cancelled'){if(o.status==='confirmed'&&p)p.stock+=o.qty;o.status='cancelled';return 'অর্ডার বাতিল হয়েছে। কোনো টাকা ফেরত পাঠানো হয়নি।'}
 return 'অর্ডারে আর কোনো পরিবর্তন হয়নি।';
}
const sales=orders=>orders.filter(o=>o.status==='confirmed'&&o.paid).reduce((sum,o)=>sum+o.price*o.qty,0);
const productLine=p=>'<span class="emoji" aria-hidden="true">'+e(p.icon)+'</span><div><strong>'+e(p.name)+'</strong><p class="muted">'+money(p.price)+' · স্টক '+num(p.stock)+'</p></div>';
function home(){
 return '<section class="hero"><small>পেমেন্ট পাওয়া, বাতিল নয়</small><h2>মোট বিক্রি</h2><p class="amount">'+money(sales(state.orders))+'</p><small>নমুনা দোকানের হিসাব · বাংলাদেশি টাকা</small></section><div class="grid">'+[['অপেক্ষায় অর্ডার',state.orders.filter(o=>o.status==='pending').length],['বিক্রির পণ্য',state.products.length],['কম স্টক (৫ বা কম)',state.products.filter(p=>p.stock<=5).length]].map(([a,b])=>'<article class="card"><p class="muted">'+a+'</p><p class="stat">'+num(b)+'</p></article>').join('')+'</div><section class="panel"><div class="section"><h2>যেসব পণ্য বিক্রি করছেন</h2><button data-go="products">পণ্য দেখুন</button></div>'+state.products.map(p=>'<div class="row"><div class="product">'+productLine(p)+'</div></div>').join('')+'</section>';
}
function products(){const p=state.products.find(x=>x.id===editing);
 return '<div class="stack"><section class="panel"><h2>'+(p?'পণ্য সম্পাদনা':'নতুন পণ্য')+'</h2><form class="form" data-form="product"><label>নাম<input name="name" required maxlength="70" value="'+e(p?.name??'')+'"></label><label>দাম (৳)<input name="price" type="number" required min="0" max="1000000" value="'+e(p?.price??'')+'"></label><label>স্টক<input name="stock" type="number" required min="0" max="1000000" value="'+e(p?.stock??'')+'"></label><button class="primary" type="submit">সেভ করুন</button>'+(p?'<button type="button" data-edit="0">বাতিল</button>':'')+'</form></section><section class="panel"><h2>পণ্যের তালিকা</h2>'+state.products.map(p=>'<div class="row"><div class="product">'+productLine(p)+'</div><button data-edit="'+p.id+'">সম্পাদনা</button></div>').join('')+'</section></div>';
}
function orders(){return '<div class="stack"><section class="panel"><h2>নতুন ডেমো অর্ডার</h2><form class="form" data-form="order"><label>কাস্টমারের নাম<input name="customer" maxlength="70" required></label><label>পণ্য<select name="product">'+state.products.map(p=>'<option value="'+p.id+'">'+e(p.name)+'</option>').join('')+'</select></label><label>পরিমাণ<input name="qty" type="number" required min="1" max="1000" value="1"></label><button class="primary" type="submit">অর্ডার যোগ করুন</button></form></section><section class="panel"><h2>অর্ডারের তালিকা</h2>'+state.orders.slice().reverse().map(o=>'<div class="row"><div><strong>#'+num(o.id)+' · '+e(o.customer)+'</strong><p>'+e(o.label)+' × '+num(o.qty)+' · '+money(o.qty*o.price)+'</p><small>'+status[o.status]+(o.status==='confirmed'?(o.paid?' · পেমেন্ট পাওয়া':' · পেমেন্ট বাকি'):'')+'</small></div><div class="actions">'+(o.status==='pending'?button(o,'confirm','কনফার্ম'):o.status==='confirmed'&&!o.paid?button(o,'paid','পেমেন্ট পাওয়া গেছে'):'')+(o.status!=='cancelled'?button(o,'cancel','বাতিল'):'')+'</div></div>').join('')+'</section></div>';}
function button(o,action,label){return '<button '+(action==='cancel'?'class="danger" ':'')+'data-order="'+o.id+'" data-action="'+action+'">'+label+'</button>';}
function inbox(){let name=people[channel];return '<section class="panel stack"><h2>চ্যানেল ইনবক্স</h2><div class="tabs">'+channels.map(c=>'<button class="'+(channel===c?'primary':'')+'" data-channel="'+c+'">'+c+'</button>').join('')+'</div><p class="muted">নমুনা চ্যাট। কোনো লাইভ অ্যাকাউন্ট যুক্ত নেই।</p>'+(opened?'<div class="row"><strong>'+name+'</strong><button data-chat="close">তালিকায় ফিরুন</button></div><div class="chat"><div class="bubble">হ্যালো, পণ্যটা কি স্টকে আছে?</div>'+(state.chats[channel]??[]).map(m=>'<div class="bubble mine">'+e(m)+'</div>').join('')+'</div><form class="form" data-form="chat"><label>ডেমো মেসেজ<input name="message" required maxlength="500"></label><button type="submit" class="primary">ডেমোতে যোগ করুন</button></form>':'<div class="row"><button data-chat="open">'+name+' · চ্যাট খুলুন</button></div>')+'</section>';}
function render(){ $('heading').textContent=titles[page];for(const b of $('nav').querySelectorAll('[data-page]'))b.setAttribute('aria-current',b.dataset.page===page?'page':'false');$('content').innerHTML=({home,products,orders,inbox})[page]();}
function go(value){page=value;note('');render();$('heading').focus();}
$('enter').onclick=()=>{$('gate').hidden=true;$('layout').hidden=false;go('home')};
$('nav').onclick=ev=>{const b=ev.target.closest('[data-page]');if(b)go(b.dataset.page)};
$('content').onclick=ev=>{const b=ev.target.closest('button');if(!b)return;const d=b.dataset;if(d.go)go(d.go);if(d.edit){editing=Number(d.edit)||null;render();$('content').querySelector('input')?.focus()}if(d.channel){channel=d.channel;opened=false;note('');render()}if(d.chat){opened=d.chat==='open';render()}if(d.order){const o=state.orders.find(x=>x.id===Number(d.order));const p=state.products.find(x=>x.id===o?.product);write(transition(o,p,d.action))}};
$('content').onsubmit=ev=>{ev.preventDefault();const f=ev.target;const data=new FormData(f);
if(f.dataset.form==='product'){const name=String(data.get('name')).trim(),price=Number(data.get('price')),stock=Number(data.get('stock'));if(!name||![price,stock].every(x=>Number.isSafeInteger(x)&&x>=0&&x<=1000000))return note('পণ্যের তথ্য ঠিক করে দিন।');let p=state.products.find(p=>p.id===editing);if(p)Object.assign(p,{name,price,stock});else state.products.push({id:Math.max(0,...state.products.map(p=>p.id))+1,name,price,stock,icon:'📦'});editing=null;write('পণ্য সেভ হয়েছে।')}
if(f.dataset.form==='order'){const customer=String(data.get('customer')).trim(),p=state.products.find(p=>p.id===Number(data.get('product'))),qty=Number(data.get('qty'));if(!customer||!p||!Number.isSafeInteger(qty)||qty<1||qty>1000)return note('অর্ডারের তথ্য ঠিক করে দিন।');state.orders.push({id:Math.max(100,...state.orders.map(o=>o.id))+1,customer,product:p.id,label:p.name,qty,price:p.price,status:'pending',paid:false});write('অর্ডার যোগ হয়েছে। কনফার্ম না করা পর্যন্ত স্টক বদলাবে না।')}
if(f.dataset.form==='chat'){const message=String(data.get('message')).trim();if(!message)return note('মেসেজ লিখুন।');(state.chats[channel]??=[]).push(message);write('ডেমো চ্যাটে যোগ হয়েছে। কোনো বাস্তব মেসেজ পাঠানো হয়নি।')}
};

