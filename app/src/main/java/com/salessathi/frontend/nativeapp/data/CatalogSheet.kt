package com.salessathi.frontend.nativeapp.data

import java.io.*
import java.nio.ByteBuffer
import java.nio.charset.*
import java.util.Locale
import java.util.zip.*
import java.util.regex.Pattern
import javax.xml.parsers.*
import org.w3c.dom.*
import org.xml.sax.InputSource

/** Bounded one-sheet XLSX and UTF-8 CSV. Never extracts archives or evaluates formulas. */
class CatalogSheet private constructor() {
    companion object {
        @JvmField val HEADERS = arrayOf("id","revision","title","category","description","price","stock","active","expected_stock")
        const val MAX_BYTES = 4*1024*1024
        const val MAX_XML = 2*1024*1024
        const val MAX_ROWS = 551
        private const val NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
        private val ALLOWED = setOf("[Content_Types].xml","_rels/.rels","xl/workbook.xml","xl/_rels/workbook.xml.rels","xl/worksheets/sheet1.xml","xl/sharedStrings.xml","xl/styles.xml","xl/theme/theme1.xml","docProps/core.xml","docProps/app.xml")
        @JvmStatic fun bad() = IOException("শুধু এক-sheet plain .xlsx বা UTF-8 CSV ব্যবহার করুন; ফর্মুলা, লিংক, macro বা অজানা কলাম গ্রহণযোগ্য নয়।")
        @JvmStatic @Throws(IOException::class)
        fun bounded(input: InputStream?, max: Int): ByteArray {
            if (input == null) throw bad()
            val out=ByteArrayOutputStream(); val b=ByteArray(8192)
            while(true) {
                val n=input.read(b); if(n == -1) break
                if(out.size()+n>max) throw IOException("ফাইল বা XML আকার সীমা অতিক্রম করেছে।")
                out.write(b,0,n)
            }
            return out.toByteArray()
        }
        private fun utf8(b:ByteArray):String = try {
            StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(b)).toString().removePrefix("\uFEFF")
        } catch(e: CharacterCodingException) { throw bad() }
        private fun validate(rows:List<Array<String>>):List<Array<String>> {
            if(rows.isEmpty() || !rows[0].contentEquals(HEADERS) || rows.size>MAX_ROWS) throw bad()
            return rows.drop(1).filter { row ->
                if(row.size!=HEADERS.size) throw bad()
                row.any { it.trim { c -> c <= ' ' }.isNotEmpty() }
            }
        }
        @JvmStatic @Throws(Exception::class)
        fun read(content:ByteArray?):List<Array<String>> {
            if(content==null||content.isEmpty()||content.size>MAX_BYTES) throw bad()
            return if(content.size>3&&content[0]=='P'.code.toByte()&&content[1]=='K'.code.toByte()) readXlsx(content) else readCsv(content)
        }
        @JvmStatic @Throws(IOException::class)
        fun readCsv(b:ByteArray?):List<Array<String>> {
            if(b==null||b.size>MAX_BYTES) throw bad()
            val s=utf8(b); val rows=mutableListOf<Array<String>>();val cells=mutableListOf<String>();val cell=StringBuilder()
            var quoted=false;var closed=false;var started=false;var i=0
            while(i<s.length) {
                val c=s[i]
                if(quoted) {
                    if(c=='"') { if(i+1<s.length&&s[i+1]=='"'){cell.append('"');i++}else{quoted=false;closed=true} }
                    else cell.append(c)
                } else if(c=='"') {
                    if(started||closed||cell.isNotEmpty()) throw bad()
                    quoted=true;started=true
                } else if(c==','||c=='\n'||c=='\r') {
                    cells.add(cell.toString());if(cells.size>9)throw bad();cell.setLength(0);started=false;closed=false
                    if(c!=','){
                        if(c=='\r'&&i+1<s.length&&s[i+1]=='\n')i++
                        if(cells.size==1&&cells[0].isEmpty()&&i==s.length-1){cells.clear();i++;continue}
                        rows.add(cells.toTypedArray());cells.clear();if(rows.size>MAX_ROWS)throw bad()
                    }
                } else { if(closed) throw bad();cell.append(c);started=true }
                if(cell.length>2000)throw bad()
                i++
            }
            if(quoted)throw bad()
            if(started||closed||cell.isNotEmpty()||cells.isNotEmpty()){cells.add(cell.toString());rows.add(cells.toTypedArray())}
            return validate(rows)
        }
        private fun xml(bytes:ByteArray):Document {
            val s=utf8(bytes);val upper=s.uppercase(Locale.ROOT)
            if(listOf("<!DOCTYPE","<!ENTITY","MACROENABLED","VBAPROJECT","EXTERNALLINK","TARGETMODE=\"EXTERNAL\"","TARGETMODE='EXTERNAL'").any{upper.contains(it)})throw bad()
            val f=DocumentBuilderFactory.newInstance()
            f.isNamespaceAware=true;f.isExpandEntityReferences=false
            try{f.isXIncludeAware=false}catch(_:UnsupportedOperationException){}
            for(flag in listOf("http://apache.org/xml/features/disallow-doctype-decl","http://xml.org/sax/features/external-general-entities","http://xml.org/sax/features/external-parameter-entities"))
                try{f.setFeature(flag,flag.endsWith("disallow-doctype-decl"))}catch(_:ParserConfigurationException){}
            val builder=f.newDocumentBuilder()
            builder.setEntityResolver { _,_ -> throw org.xml.sax.SAXException("External entity forbidden") }
            builder.setErrorHandler(org.xml.sax.helpers.DefaultHandler())
            return builder.parse(InputSource(StringReader(s)))
        }
        private fun elements(within:Element,tag:String):List<Element> {
            val nodes=within.getElementsByTagNameNS("*",tag)
            return (0 until nodes.length).map{nodes.item(it) as Element}
        }
        private fun textRuns(el:Element):String {
            val s=StringBuilder()
            for(t in elements(el,"t")){s.append(t.textContent);if(s.length>2000)throw bad()}
            return s.toString()
        }
        private fun firstValue(c:Element,name:String):String {
            val v=elements(c,name);if(v.isEmpty())return "";if(v.size!=1)throw bad();return v[0].textContent
        }
        @JvmStatic @Throws(Exception::class)
        fun readXlsx(b:ByteArray?):List<Array<String>> {
            if(b==null||b.size>MAX_BYTES)throw bad()
            val files=linkedMapOf<String,ByteArray>();var decoded=0
            ZipInputStream(ByteArrayInputStream(b)).use { zip ->
                while(true){
                    val e=zip.nextEntry?:break;val name=e.name
                    if(name !in ALLOWED||e.isDirectory||name in files||files.size>=ALLOWED.size)throw bad()
                    val data=bounded(zip,MAX_XML);decoded+=data.size
                    if(decoded>MAX_BYTES*2)throw bad()
                    files[name]=data;zip.closeEntry()
                }
            }
            for(required in listOf("[Content_Types].xml","_rels/.rels","xl/workbook.xml","xl/_rels/workbook.xml.rels","xl/worksheets/sheet1.xml"))if(required !in files)throw bad()
            val docs=files.mapValues{xml(it.value)}
            fun root(name:String):Element=docs[name]?.documentElement?:throw bad()
            for(key in listOf("_rels/.rels","xl/_rels/workbook.xml.rels")){
                val elRoot=root(key);if(elRoot.localName!="Relationships")throw bad();val ids=mutableSetOf<String>()
                for(el in elements(elRoot,"Relationship")){
                    val target=el.getAttribute("Target");val mode=el.getAttribute("TargetMode");val id=el.getAttribute("Id")
                    if(mode.isNotEmpty()||id.isEmpty()||!ids.add(id)||target.contains("..")||target.contains(":")||target.contains("\\"))throw bad()
                    val resolved=if(target.startsWith("/"))target.substring(1) else (if(key.startsWith("xl/"))"xl/" else "")+target
                    if(resolved !in ALLOWED||resolved !in files)throw bad()
                }
            }
            val wr=root("xl/workbook.xml");val sheets=elements(wr,"sheet")
            if(wr.localName!="workbook"||sheets.size!=1)throw bad()
            val sheetId=sheets[0].getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id")
            if(elements(root("xl/_rels/workbook.xml.rels"),"Relationship").count{it.getAttribute("Id")==sheetId&&it.getAttribute("Type").endsWith("/worksheet")&&it.getAttribute("Target") in listOf("worksheets/sheet1.xml","/xl/worksheets/sheet1.xml")}!=1)throw bad()
            val shared=mutableListOf<String>()
            if("xl/sharedStrings.xml" in docs) for(si in elements(root("xl/sharedStrings.xml"),"si")){
                if(shared.size>=MAX_ROWS*9)throw bad();shared.add(textRuns(si))
            }
            val sheet=root("xl/worksheets/sheet1.xml")
            if(sheet.localName!="worksheet"||listOf("f","hyperlink","drawing","oleObject").any{elements(sheet,it).isNotEmpty()})throw bad()
            val rows=mutableListOf<Array<String>>();var previous=0
            for(row in elements(sheet,"row")){
                val r=row.getAttribute("r").toIntOrNull()?:throw bad()
                if(r<=previous||r>MAX_ROWS||(previous==0&&r!=1))throw bad()
                previous=r;val values=Array(9){""};val set=BooleanArray(9)
                for(c in elements(row,"c")){
                    val m=Pattern.compile("([A-I])([0-9]+)").matcher(c.getAttribute("r"))
                    if(!m.matches()||m.group(2).toIntOrNull()!=r)throw bad()
                    val col=m.group(1)[0]-'A';if(set[col])throw bad();set[col]=true
                    val v=when(c.getAttribute("t")){
                        "inlineStr"->textRuns(c)
                        "s"->{val idx=firstValue(c,"v").toIntOrNull()?:throw bad();shared.getOrNull(idx)?:throw bad()}
                        "","n","b","str"->firstValue(c,"v")
                        else->throw bad()
                    }
                    if(v.length>2000)throw bad();values[col]=v
                }
                rows.add(values);if(rows.size>MAX_ROWS)throw bad()
            }
            return validate(rows)
        }
        private fun validXmlText(s:String):Boolean {
            var i=0
            while(i<s.length){val c=s.codePointAt(i);if(!(c==9||c==10||c==13||c in 0x20..0xD7FF||c in 0xE000..0xFFFD||c in 0x10000..0x10FFFF))return false;i+=Character.charCount(c)}
            return true
        }
        private fun escape(s:String)=s.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace("\"","&quot;").replace("'","&apos;")
        @JvmStatic @Throws(IOException::class)
        fun writeXlsx(data:List<Array<String?>>):ByteArray {
            if(data.size>550)throw bad()
            val rows=mutableListOf<Array<out String?>>();rows.add(HEADERS);rows.addAll(data)
            val sheet=StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\"?><worksheet xmlns=\"$NS\"><sheetData>")
            for((i,row) in rows.withIndex()){
                if(row.size!=9)throw bad();val r=i+1;sheet.append("<row r=\"").append(r).append("\">")
                for(j in 0..8){
                    val v=row[j]?:"";if(v.length>2000||!validXmlText(v))throw bad()
                    sheet.append("<c r=\"").append('A'+j).append(r).append("\" t=\"inlineStr\"><is><t xml:space=\"preserve\">").append(escape(v)).append("</t></is></c>")
                }
                sheet.append("</row>")
            }
            sheet.append("</sheetData></worksheet>")
            val parts=linkedMapOf<String,String>()
        parts["[Content_Types].xml"] = "<?xml version=\"1.0\"?><Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/><Override PartName=\"/xl/worksheets/sheet1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/></Types>"
        parts["_rels/.rels"] = "<?xml version=\"1.0\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>"
        parts["xl/workbook.xml"] = "<?xml version=\"1.0\"?><workbook xmlns=\"$NS\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"><sheets><sheet name=\"Catalog\" sheetId=\"1\" r:id=\"rId1\"/></sheets></workbook>"
        parts["xl/_rels/workbook.xml.rels"] = "<?xml version=\"1.0\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet1.xml\"/></Relationships>"
            parts["xl/worksheets/sheet1.xml"]=sheet.toString()
            val out=ByteArrayOutputStream()
            ZipOutputStream(out).use{zip->
                for((name,part)in parts){val bytes=part.toByteArray(StandardCharsets.UTF_8);if(bytes.size>MAX_XML)throw bad();zip.putNextEntry(ZipEntry(name));zip.write(bytes);zip.closeEntry()}
            }
            if(out.size()>MAX_BYTES)throw bad()
            return out.toByteArray()
        }
    }
}
