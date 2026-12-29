import com.salessathi.frontend.nativeapp.data.*;
import org.json.*;
import java.util.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.zip.*;
import static com.salessathi.frontend.nativeapp.data.ControllerApi.obj;
public final class CatalogSheetTest {
    interface W{void run()throws Exception;}
    static void yes(boolean b,String m){if(!b)throw new AssertionError(m);}
    static void denied(W w)throws Exception{try{w.run();throw new AssertionError("malformed sheet accepted");}catch(Exception expected){}}
    static byte[] altered(byte[] original,String entry,String replace,String addedName)throws Exception{ByteArrayOutputStream out=new ByteArrayOutputStream();try(ZipInputStream in=new ZipInputStream(new ByteArrayInputStream(original));ZipOutputStream zip=new ZipOutputStream(out)){ZipEntry e;while((e=in.getNextEntry())!=null){byte[] data=CatalogSheet.bounded(in,CatalogSheet.MAX_XML);zip.putNextEntry(new ZipEntry(e.getName()));zip.write(e.getName().equals(entry)?replace.getBytes(StandardCharsets.UTF_8):data);zip.closeEntry();}if(addedName!=null){zip.putNextEntry(new ZipEntry(addedName));zip.write("bad".getBytes(StandardCharsets.UTF_8));zip.closeEntry();}}return out.toByteArray();}
    public static void main(String[] args)throws Exception {
        String[] input={"42","2","বাংলা জামা & <শার্ট>","Clothes","বিবরণ, \"quoted\"\nমাল্টিলাইন 🙂","900","5","true","3"};byte[] xlsx=CatalogSheet.writeXlsx(Collections.singletonList(input));yes(Arrays.equals(CatalogSheet.read(xlsx).get(0),input),"actual XLSX roundtrip");yes(CatalogSheet.read(CatalogSheet.writeXlsx(Collections.emptyList())).isEmpty(),"empty template");
        String csv=String.join(",",CatalogSheet.HEADERS)+"\r\n42,2,\"বাংলা জামা & <শার্ট>\",Clothes,\"বিবরণ, \"\"quoted\"\"\nমাল্টিলাইন 🙂\",900,5,true,3\r\n";yes(Arrays.equals(CatalogSheet.read(csv.getBytes(StandardCharsets.UTF_8)).get(0),input),"UTF-8 CSV quote/multiline");
        denied(()->CatalogSheet.read("wrong\nx".getBytes(StandardCharsets.UTF_8)));denied(()->CatalogSheet.read(altered(xlsx,"xl/worksheets/sheet1.xml","<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><sheetData><row r=\"1\"><c r=\"A1\"><f>1+1</f></c></row></sheetData></worksheet>",null)));denied(()->CatalogSheet.read(altered(xlsx,null,null,"xl/vbaProject.bin")));denied(()->CatalogSheet.read(altered(xlsx,null,null,"../payload.xml")));denied(()->CatalogSheet.read(altered(xlsx,"xl/_rels/workbook.xml.rels","<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"https://example.invalid\" TargetMode=\"External\"/></Relationships>",null)));
        denied(()->CatalogSheet.read(altered(xlsx,"xl/workbook.xml","<!DOCTYPE a [<!ENTITY e SYSTEM 'file:///secret'>]><workbook>&e;</workbook>",null)));
        denied(()->CatalogSheet.read(altered(xlsx,"xl/worksheets/sheet1.xml","invalid xml",null))); // replaced below for Java 8
        JSONObject original=obj("id",42,"revision",2,"title","Old","category","Clothes","description","", "price",900,"stock",3,"active",true);JSONArray current=new JSONArray().put(original);CatalogDraft p=CatalogDraft.stage(Collections.singletonList(input),current);yes(p.canApply()&&p.changes.size()==1&&p.changes.get(0).fields.contains("stock"),"staged old vs new");CatalogDraft.revalidate(p.payload(),current);
        JSONObject stale=new JSONObject(original.toString()).put("stock",2);denied(()->CatalogDraft.revalidate(p.payload(),new JSONArray().put(stale)));yes(!CatalogDraft.stage(Arrays.asList(input,input),current).canApply(),"duplicate SKU denied");String[] formula=input.clone();formula[2]="=HYPERLINK(1)";yes(!CatalogDraft.stage(Collections.singletonList(formula),current).canApply(),"formula-like text denied");
        String[] added={"","","New","Category","", "10","1","true",""};yes(CatalogDraft.stage(Collections.singletonList(added),current).canApply(),"new SKU blank IDs accepted");
        JSONArray oversized=new JSONArray();for(int i=1;i<=551;i++)oversized.put(obj("id",i,"revision",2,"stock",3,"title","x","category","Clothes","description","","price",900,"active",true));yes(!CatalogDraft.stage(Collections.singletonList(input),oversized).canApply(),"server catalog cap known");
        if(args.length>0){try(FileOutputStream out=new FileOutputStream(args[0])){out.write(xlsx);}}
        System.out.println("PASS actual XLSX/CSV Unicode + quoted import/export, formula/external/macro/traversal/DOCTYPE rejection, exact preview, stock/revision stale and duplicate rejection, server cap");
    }
}
