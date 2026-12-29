package com.salessathi.frontend.nativeapp.data;
import org.json.*;
import java.io.IOException;
import java.util.*;

/** Validated atomic batch tied to the exact current Market product revision and stock. */
public final class CatalogDraft {
    public static final int LIMIT=550;
    public static final String[] MUTABLE={"title","category","description","price","stock","active"};
    public static final class Change {
        public final JSONObject row,old;public final List<String> fields;public final int inputRow;
        Change(JSONObject row,JSONObject old,List<String> fields,int index){this.row=row;this.old=old;this.fields=Collections.unmodifiableList(fields);inputRow=index;}
    }
    public final List<Change> changes;public final List<String> errors;public final int added,unchanged;public final String key;
    private CatalogDraft(List<Change> changes,List<String> errors,int added,int unchanged,String key){this.changes=Collections.unmodifiableList(changes);this.errors=Collections.unmodifiableList(errors);this.added=added;this.unchanged=unchanged;this.key=key;}
    public boolean canApply(){return !changes.isEmpty()&&errors.isEmpty();}
    public JSONArray payload()throws Exception{if(!canApply())throw new IOException("No valid catalog preview");JSONArray rows=new JSONArray();for(Change c:changes)rows.put(new JSONObject(c.row.toString()));return rows;}
    static int number(String raw,int lo,int hi,String field)throws IOException{try{String s=raw.trim();if(!s.matches("[0-9]{1,9}"))throw new Exception();int n=Integer.parseInt(s);if(n<lo||n>hi)throw new Exception();return n;}catch(Exception e){throw new IOException(field+" "+lo+"–"+hi+" পূর্ণসংখ্যা হতে হবে।");}}
    static String plain(String raw,int max,boolean required)throws IOException{String s=raw==null?"":raw;if(required)s=s.trim();if((required&&s.isEmpty())||s.codePointCount(0,s.length())>max)throw new IOException("পণ্যের লেখা সীমা অতিক্রম করেছে।");for(int i=0;i<s.length();i++){char c=s.charAt(i);if(c<32&&c!='\t'&&c!='\r'&&c!='\n')throw new IOException("Invalid text character");}String t=s.trim();if(!t.isEmpty()&&(t.charAt(0)=='='||t.charAt(0)=='+'||t.charAt(0)=='@'||t.charAt(0)=='-'))throw new IOException("Formula-like text গ্রহণযোগ্য নয়।");return s;}
    static boolean bool(String x)throws IOException{String s=x.trim().toLowerCase(Locale.ROOT);if(s.equals("true")||s.equals("1"))return true;if(s.equals("false")||s.equals("0"))return false;throw new IOException("active: TRUE বা FALSE লিখুন।");}
    static JSONObject normalize(String[] raw)throws Exception{if(raw==null||raw.length!=9)throw new IOException("Nine columns required");boolean fresh=raw[0].trim().isEmpty();if(fresh&&(!raw[1].trim().isEmpty()||!raw[8].trim().isEmpty()))throw new IOException("নতুন পণ্যের ID, revision ও expected_stock ফাঁকা রাখুন।");
        return ControllerApi.obj("id",fresh?JSONObject.NULL:number(raw[0],1,999999999,"ID"),"revision",fresh?JSONObject.NULL:number(raw[1],1,999999999,"revision"),"title",plain(raw[2],120,true),"category",plain(raw[3],60,true),"description",plain(raw[4],500,false),"price",number(raw[5],1,100000000,"price"),"stock",number(raw[6],0,100000,"stock"),"active",bool(raw[7]),"expected_stock",fresh?JSONObject.NULL:number(raw[8],0,100000,"expected_stock"));}
    public static String[] exportRow(JSONObject p){return new String[]{p.optString("id"),p.optString("revision"),p.optString("title"),p.optString("category"),p.optString("description",""),p.optString("price"),p.optString("stock"),String.valueOf(p.optBoolean("active")),p.optString("stock")};}
    public static CatalogDraft stage(List<String[]> raw,JSONArray products){return stage(raw,products,UUID.randomUUID().toString());}
    private static CatalogDraft stage(List<String[]> raw,JSONArray products,String key){List<Change> changes=new ArrayList<>();List<String> errors=new ArrayList<>();Map<Long,JSONObject> current=new HashMap<>();Set<Integer> seen=new HashSet<>();int newCount=0,unchanged=0;
        for(int i=0;i<products.length();i++){JSONObject p=products.optJSONObject(i);if(p!=null)current.put(p.optLong("id"),p);}
        if(raw==null||raw.size()>LIMIT){errors.add("এক ব্যাচে সর্বোচ্চ ৫৫০টি সারি।");return new CatalogDraft(changes,errors,0,0,key);}
        for(int i=0;i<raw.size();i++)try{JSONObject row=normalize(raw.get(i));JSONObject old=null;if(row.isNull("id"))newCount++;else{int id=row.getInt("id");if(!seen.add(id))throw new IOException("একই SKU একাধিকবার রয়েছে।");old=current.get((long)id);if(old==null||old.optLong("revision")!=row.getInt("revision")||old.optLong("stock")!=row.getInt("expected_stock"))throw new IOException("SKU revision/stock বদলেছে। নতুন export নিন।");}
            List<String> changed=new ArrayList<>();for(String f:MUTABLE)if(old==null||!equalField(old,row,f))changed.add(f);if(changed.isEmpty())unchanged++;else changes.add(new Change(row,old==null?null:oldFields(old),changed,i+2));
        }catch(Exception e){errors.add("সারি "+(i+2)+": "+(e instanceof IOException?e.getMessage():"অকার্যকর তথ্য"));}
        // The current verified server's limit is 550 products total, even when an oversized legacy catalog already exists.
        if(!changes.isEmpty()&&current.size()+newCount>LIMIT)errors.add("বর্তমান server bulk limit ৫৫০টি পণ্য; এই catalog-এর batch এখন সেভ করা যাবে না।");
        return new CatalogDraft(changes,errors,newCount,unchanged,key);
    }
    private static JSONObject oldFields(JSONObject old)throws Exception{JSONObject o=new JSONObject();for(String k:CatalogSheet.HEADERS)if(!k.equals("expected_stock"))o.put(k,old.opt(k));return o;}
    private static boolean sameRow(JSONObject a,JSONObject b){if(a.length()!=9||b.length()!=9)return false;for(String k:CatalogSheet.HEADERS){Object x=a.opt(k),y=b.opt(k);if(x instanceof Number&&y instanceof Number){try{if(new java.math.BigDecimal(x.toString()).compareTo(new java.math.BigDecimal(y.toString()))!=0)return false;}catch(Exception e){return false;}}else if(!Objects.equals(x,y))return false;}return true;}
    private static boolean equalField(JSONObject old,JSONObject next,String f){if(f.equals("price")||f.equals("stock"))return old.optLong(f,-1)==next.optLong(f,-2);if(f.equals("active"))return old.optBoolean(f)==next.optBoolean(f);return old.optString(f,"").equals(next.optString(f,""));}
    public static void revalidate(JSONArray rows,JSONArray fresh)throws Exception{
        if(rows==null||rows.length()==0||rows.length()>LIMIT)throw new IOException("Invalid batch");List<String[]> raw=new ArrayList<>();for(int i=0;i<rows.length();i++){JSONObject p=rows.getJSONObject(i);if(p.length()!=9)throw new IOException("Unexpected catalog field");String[] values=new String[9];for(int j=0;j<9;j++){String h=CatalogSheet.HEADERS[j];if(!p.has(h))throw new IOException("Missing catalog field");values[j]=p.isNull(h)?"":p.get(h).toString();}raw.add(values);}
        CatalogDraft check=stage(raw,fresh);if(!check.canApply()||check.changes.size()!=rows.length())throw new IOException("Market catalog বদলেছে; নতুন preview নিন।");JSONArray normalized=check.payload();for(int i=0;i<rows.length();i++)if(!sameRow(rows.getJSONObject(i),normalized.getJSONObject(i)))throw new IOException("Preview row mismatch");
    }
}
