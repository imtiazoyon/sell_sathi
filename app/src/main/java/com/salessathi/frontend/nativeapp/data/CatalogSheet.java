package com.salessathi.frontend.nativeapp.data;
import java.io.*;
import java.nio.*;
import java.nio.charset.*;
import java.util.*;
import java.util.zip.*;
import java.util.regex.*;
import javax.xml.parsers.*;
import org.w3c.dom.*;
import org.xml.sax.InputSource;

/** Bounded, plain one-sheet XLSX/UTF-8 CSV; no formula evaluation, archives never extracted. */
public final class CatalogSheet {
    private CatalogSheet(){}
    public static final String[] HEADERS={"id","revision","title","category","description","price","stock","active","expected_stock"};
    public static final int MAX_BYTES=4*1024*1024,MAX_XML=2*1024*1024,MAX_ROWS=551;
    private static final String NS="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    private static final Set<String> ALLOWED=new HashSet<>(Arrays.asList("[Content_Types].xml","_rels/.rels","xl/workbook.xml","xl/_rels/workbook.xml.rels","xl/worksheets/sheet1.xml","xl/sharedStrings.xml","xl/styles.xml","xl/theme/theme1.xml","docProps/core.xml","docProps/app.xml"));
    static IOException bad(){return new IOException("শুধু এক-sheet plain .xlsx বা UTF-8 CSV ব্যবহার করুন; ফর্মুলা, লিংক, macro বা অজানা কলাম গ্রহণযোগ্য নয়।");}
    public static byte[] bounded(InputStream in,int max)throws IOException{if(in==null)throw bad();ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1){if(out.size()+n>max)throw new IOException("ফাইল বা XML আকার সীমা অতিক্রম করেছে।");out.write(b,0,n);}return out.toByteArray();}
    private static String utf8(byte[] b)throws IOException{try{String s=StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(b)).toString();return s.startsWith("\uFEFF")?s.substring(1):s;}catch(CharacterCodingException e){throw bad();}}
    private static List<String[]> validate(List<String[]> rows)throws IOException{if(rows.isEmpty()||!Arrays.equals(rows.get(0),HEADERS)||rows.size()>MAX_ROWS)throw bad();List<String[]> data=new ArrayList<>();for(int i=1;i<rows.size();i++){String[] row=rows.get(i);if(row.length!=HEADERS.length)throw bad();boolean blank=true;for(String v:row)blank=blank&&v.trim().isEmpty();if(!blank)data.add(row);}return data;}
    public static List<String[]> read(byte[] content)throws Exception{if(content==null||content.length==0||content.length>MAX_BYTES)throw bad();return content.length>3&&content[0]=='P'&&content[1]=='K'?readXlsx(content):readCsv(content);}
    public static List<String[]> readCsv(byte[] b)throws IOException{
        if(b==null||b.length>MAX_BYTES)throw bad();String s=utf8(b);List<String[]> rows=new ArrayList<>();List<String> cells=new ArrayList<>();StringBuilder cell=new StringBuilder();boolean quoted=false,closed=false,started=false;
        for(int i=0;i<s.length();i++){char c=s.charAt(i);if(quoted){if(c=='"'){if(i+1<s.length()&&s.charAt(i+1)=='"'){cell.append('"');i++;}else{quoted=false;closed=true;}}else cell.append(c);}else if(c=='"'){if(started||closed||cell.length()>0)throw bad();quoted=true;started=true;}else if(c==','||c=='\n'||c=='\r'){
            cells.add(cell.toString());if(cells.size()>9)throw bad();cell.setLength(0);started=false;closed=false;
            if(c!=','){if(c=='\r'&&i+1<s.length()&&s.charAt(i+1)=='\n')i++;if(cells.size()==1&&cells.get(0).isEmpty()&&i==s.length()-1){cells.clear();continue;}rows.add(cells.toArray(new String[0]));cells.clear();if(rows.size()>MAX_ROWS)throw bad();}
        }else{if(closed)throw bad();cell.append(c);started=true;}if(cell.length()>2000)throw bad();}
        if(quoted)throw bad();if(started||closed||cell.length()>0||!cells.isEmpty()){cells.add(cell.toString());rows.add(cells.toArray(new String[0]));}
        return validate(rows);
    }
    private static Document xml(byte[] bytes)throws Exception{
        String s=utf8(bytes);String upper=s.toUpperCase(Locale.ROOT);if(upper.contains("<!DOCTYPE")||upper.contains("<!ENTITY")||upper.contains("MACROENABLED")||upper.contains("VBAPROJECT")||upper.contains("EXTERNALLINK")||upper.contains("TARGETMODE=\"EXTERNAL\"")||upper.contains("TARGETMODE='EXTERNAL'"))throw bad();
        DocumentBuilderFactory f=DocumentBuilderFactory.newInstance();f.setNamespaceAware(true);f.setExpandEntityReferences(false);try{f.setXIncludeAware(false);}catch(UnsupportedOperationException ignored){}
        for(String flag:Arrays.asList("http://apache.org/xml/features/disallow-doctype-decl","http://xml.org/sax/features/external-general-entities","http://xml.org/sax/features/external-parameter-entities"))try{f.setFeature(flag,flag.endsWith("disallow-doctype-decl"));}catch(ParserConfigurationException ignored){}
        DocumentBuilder builder=f.newDocumentBuilder();builder.setEntityResolver((publicId,systemId)->{throw new org.xml.sax.SAXException("External entity forbidden");});builder.setErrorHandler(new org.xml.sax.helpers.DefaultHandler());return builder.parse(new InputSource(new StringReader(s)));
    }
    private static List<Element> elements(Element within,String tag){NodeList nodes=within.getElementsByTagNameNS("*",tag);List<Element> out=new ArrayList<>();for(int i=0;i<nodes.getLength();i++)out.add((Element)nodes.item(i));return out;}
    private static String textRuns(Element el)throws IOException{StringBuilder s=new StringBuilder();for(Element t:elements(el,"t")){s.append(t.getTextContent());if(s.length()>2000)throw bad();}return s.toString();}
    private static String firstValue(Element c,String name)throws IOException{List<Element> v=elements(c,name);if(v.isEmpty())return "";if(v.size()!=1)throw bad();return v.get(0).getTextContent();}
    public static List<String[]> readXlsx(byte[] b)throws Exception{
        if(b==null||b.length>MAX_BYTES)throw bad();Map<String,byte[]> files=new LinkedHashMap<>();int decoded=0;
        try(ZipInputStream zip=new ZipInputStream(new ByteArrayInputStream(b))){ZipEntry e;while((e=zip.getNextEntry())!=null){String name=e.getName();if(!ALLOWED.contains(name)||e.isDirectory()||files.containsKey(name)||files.size()>=ALLOWED.size())throw bad();byte[] data=bounded(zip,MAX_XML);decoded+=data.length;if(decoded>MAX_BYTES*2)throw bad();files.put(name,data);zip.closeEntry();}}
        for(String required:Arrays.asList("[Content_Types].xml","_rels/.rels","xl/workbook.xml","xl/_rels/workbook.xml.rels","xl/worksheets/sheet1.xml"))if(!files.containsKey(required))throw bad();
        Map<String,Document> docs=new HashMap<>();for(Map.Entry<String,byte[]> e:files.entrySet())docs.put(e.getKey(),xml(e.getValue()));
        // No extra XML parts or external targets; all relationships point to explicit allowed parts.
        for(String key:Arrays.asList("_rels/.rels","xl/_rels/workbook.xml.rels")){Element root=docs.get(key).getDocumentElement();if(!"Relationships".equals(root.getLocalName()))throw bad();Set<String> ids=new HashSet<>();for(Element el:elements(root,"Relationship")){
            String target=el.getAttribute("Target"),mode=el.getAttribute("TargetMode"),id=el.getAttribute("Id");if(!mode.isEmpty()||id.isEmpty()||!ids.add(id)||target.contains("..")||target.contains(":")||target.contains("\\"))throw bad();String resolved=target.startsWith("/")?target.substring(1):(key.startsWith("xl/")?"xl/":"")+target;if(!ALLOWED.contains(resolved)||!files.containsKey(resolved))throw bad();}}
        Element wr=docs.get("xl/workbook.xml").getDocumentElement();List<Element> sheets=elements(wr,"sheet");if(!"workbook".equals(wr.getLocalName())||sheets.size()!=1)throw bad();String sheetId=sheets.get(0).getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id");
        int matches=0;for(Element rel:elements(docs.get("xl/_rels/workbook.xml.rels").getDocumentElement(),"Relationship"))if(rel.getAttribute("Id").equals(sheetId)&&rel.getAttribute("Type").endsWith("/worksheet")&&Arrays.asList("worksheets/sheet1.xml","/xl/worksheets/sheet1.xml").contains(rel.getAttribute("Target")))matches++;if(matches!=1)throw bad();
        List<String> shared=new ArrayList<>();if(docs.containsKey("xl/sharedStrings.xml")){for(Element si:elements(docs.get("xl/sharedStrings.xml").getDocumentElement(),"si")){if(shared.size()>=MAX_ROWS*9)throw bad();shared.add(textRuns(si));}}
        Element sheet=docs.get("xl/worksheets/sheet1.xml").getDocumentElement();if(!"worksheet".equals(sheet.getLocalName())||!elements(sheet,"f").isEmpty()||!elements(sheet,"hyperlink").isEmpty()||!elements(sheet,"drawing").isEmpty()||!elements(sheet,"oleObject").isEmpty())throw bad();
        List<String[]> rows=new ArrayList<>();int previous=0;for(Element row:elements(sheet,"row")){int r;try{r=Integer.parseInt(row.getAttribute("r"));}catch(Exception e){throw bad();}if(r<=previous||r>MAX_ROWS||previous==0&&r!=1)throw bad();previous=r;String[] values=new String[9];Arrays.fill(values,"");boolean[] set=new boolean[9];for(Element c:elements(row,"c")){Matcher m=Pattern.compile("([A-I])([0-9]+)").matcher(c.getAttribute("r"));if(!m.matches()||Integer.parseInt(m.group(2))!=r)throw bad();int col=m.group(1).charAt(0)-'A';if(set[col])throw bad();set[col]=true;String type=c.getAttribute("t"),v;switch(type){case "inlineStr":v=textRuns(c);break;case "s":int idx;try{idx=Integer.parseInt(firstValue(c,"v"));}catch(Exception e){throw bad();}if(idx<0||idx>=shared.size())throw bad();v=shared.get(idx);break;case "":case "n":case "b":case "str":v=firstValue(c,"v");break;default:throw bad();}if(v.length()>2000)throw bad();values[col]=v;}rows.add(values);if(rows.size()>MAX_ROWS)throw bad();}
        return validate(rows);
    }
    private static boolean validXmlText(String s){for(int i=0;i<s.length();){int c=s.codePointAt(i);if(!(c==9||c==10||c==13||c>=0x20&&c<=0xD7FF||c>=0xE000&&c<=0xFFFD||c>=0x10000&&c<=0x10FFFF))return false;i+=Character.charCount(c);}return true;}
    private static String escape(String s){return s.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace("\"","&quot;").replace("'","&apos;");}
    public static byte[] writeXlsx(List<String[]> data)throws IOException{
        if(data.size()>550)throw bad();List<String[]> rows=new ArrayList<>();rows.add(HEADERS);rows.addAll(data);StringBuilder sheet=new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\"?><worksheet xmlns=\""+NS+"\"><sheetData>");int r=0;for(String[] row:rows){if(row.length!=9)throw bad();r++;sheet.append("<row r=\"").append(r).append("\">");for(int j=0;j<9;j++){String v=row[j]==null?"":row[j];if(v.length()>2000||!validXmlText(v))throw bad();sheet.append("<c r=\"").append((char)('A'+j)).append(r).append("\" t=\"inlineStr\"><is><t xml:space=\"preserve\">").append(escape(v)).append("</t></is></c>");}sheet.append("</row>");}sheet.append("</sheetData></worksheet>");
        Map<String,String> parts=new LinkedHashMap<>();parts.put("[Content_Types].xml","<?xml version=\"1.0\"?><Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/><Override PartName=\"/xl/worksheets/sheet1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/></Types>");
        parts.put("_rels/.rels","<?xml version=\"1.0\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>");
        parts.put("xl/workbook.xml","<?xml version=\"1.0\"?><workbook xmlns=\""+NS+"\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"><sheets><sheet name=\"Catalog\" sheetId=\"1\" r:id=\"rId1\"/></sheets></workbook>");
        parts.put("xl/_rels/workbook.xml.rels","<?xml version=\"1.0\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet1.xml\"/></Relationships>");parts.put("xl/worksheets/sheet1.xml",sheet.toString());
        ByteArrayOutputStream out=new ByteArrayOutputStream();try(ZipOutputStream zip=new ZipOutputStream(out)){for(Map.Entry<String,String> part:parts.entrySet()){byte[] bytes=part.getValue().getBytes(StandardCharsets.UTF_8);if(bytes.length>MAX_XML)throw bad();zip.putNextEntry(new ZipEntry(part.getKey()));zip.write(bytes);zip.closeEntry();}}
        if(out.size()>MAX_BYTES)throw bad();return out.toByteArray();
    }
}
