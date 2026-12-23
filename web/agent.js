/* Predictable, free rule-based pilot. No LLM or social-message transmission. */
(function(root){
  const digits=x=>String(x).replace(/[০-৯]/g,c=>String('০১২৩৪৫৬৭৮৯'.indexOf(c)));
  function interpret(input,products){
    const q=String(input).trim(), n=q.toLowerCase();
    if(/^(অর্ডার|order)\s*[:：]/i.test(q)){
      const parts=q.slice(q.search(/[:：]/)+1).split('|').map(x=>x.trim());
      if(parts.length!==3||!parts[0]||parts[0].length>160)return {kind:'error',message:'ফরম্যাট: অর্ডার: ক্রেতা | পণ্যের নাম | পরিমাণ'};
      const found=products.filter(p=>p.active&&String(p.name).trim().toLowerCase()===parts[1].toLowerCase()), qty=Number(digits(parts[2]));
      if(found.length!==1)return {kind:'error',message:'সঠিক ও অনন্য পণ্যের নাম লিখুন।'};
      if(!Number.isInteger(qty)||qty<1||qty>1000||qty>found[0].stock)return {kind:'error',message:'বর্তমান স্টকের মধ্যে সঠিক পরিমাণ দিন।'};
      return {kind:'draft',customer:parts[0],product:found[0],qty};
    }
    if(/রিস্টক|restock|পুনরায়|আনা উচিত|কিনতে|চাহিদা|forecast/.test(n))return {kind:'restock'};
    if(/পেন্ডিং|pending|অর্ডার|order/.test(n))return {kind:'pending'};
    if(/স্টক|stock|inventory|পণ্য|product/.test(n))return {kind:'stock'};
    if(/বিক্রি|sales|revenue|সেল|মাস/.test(n))return {kind:'sales'};
    return {kind:'help'};
  }
  function reply(intent,s,fmt,number){
    const m=s.metrics;
    switch(intent.kind){
      case 'error':return intent.message;
      case 'draft':return 'খসড়া অর্ডার: '+intent.customer+' — '+intent.product.name+' × '+number(intent.qty)+', '+fmt(intent.product.price_paisa*intent.qty)+'। নিশ্চিত করলে অপেক্ষমাণ অর্ডার হবে; এখন স্টক কমবে না।';
      case 'sales':return 'এই মাসে পেমেন্ট পাওয়া, বাতিল নয়: '+fmt(m.monthly_paid_paisa)+'। paid অর্ডার '+number(m.monthly_paid_orders)+'টি।';
      case 'pending':return 'অপেক্ষমাণ অর্ডার '+number(m.pending_orders)+'টি; ২৪ ঘণ্টার বেশি অপেক্ষায় '+number(m.old_pending)+'টি।';
      case 'stock':return 'সক্রিয় পণ্য '+number(m.product_count)+'টি, মোট স্টক '+number(m.stock_units)+'। কম স্টক: '+(m.low_stock.map(p=>p.name+' ('+number(p.stock)+')').join(', ')||'কোনোটি নয়')+'।';
      case 'restock':{const suggestions=m.demand.filter(p=>p.history_sufficient&&p.suggested_restock>0);const missing=m.demand.filter(p=>!p.history_sufficient).length;return (suggestions.length?'৭ দিনের সাধারণ চাহিদা ও ২ ইউনিট সেফটি স্টকের অনুমান: '+suggestions.map(p=>p.name+' '+number(p.suggested_restock)+'টি').join(', '):'এখন নির্ভরযোগ্য রিস্টক সুপারিশ নেই।')+(missing?' '+number(missing)+'টি পণ্যের পর্যাপ্ত বিক্রির ইতিহাস নেই।':'')+' এটি আনুমানিক, কেনাকাটা নিজে থেকে হবে না।'}
      default:return 'আমি আপাতত নিয়মভিত্তিক ব্যবসা সহকারী। লিখুন: এই মাসের বিক্রি, কম স্টক, পেন্ডিং অর্ডার, রিস্টক, অথবা অর্ডার: ক্রেতা | পণ্য | পরিমাণ।';
    }
  }
  const api={interpret,reply}; if(typeof module!=='undefined')module.exports=api;else root.SalesAgent=api;
})(typeof globalThis!=='undefined'?globalThis:this);
