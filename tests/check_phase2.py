from pathlib import Path
import xml.etree.ElementTree as ET
r=Path('app/src/main/res'); A='{http://schemas.android.com/apk/res/android}'
colors={x.attrib['name']:x.text for x in ET.parse(r/'values/ss_colors.xml').getroot()}
def lum(h):
 c=[int(h[i:i+2],16)/255 for i in (1,3,5)]
 return sum(w*(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4) for w,v in zip((.2126,.7152,.0722),c))
def contrast(a,b):
 x,y=sorted((lum(colors[a]),lum(colors[b])));return (y+.05)/(x+.05)
for a,b in [('ss_ink','ss_paper'),('ss_ink','ss_mint'),('ss_white','ss_green'),('ss_white','ss_dark'),('ss_muted','ss_white')]:
 v=contrast(a,b);print(a,b,round(v,2));assert v>=4.5
home=(r/'layout/native_screen_home.xml').read_text();settings=(r/'layout/native_screen_settings.xml').read_text()
assert 'native_home_products' in home and 'native_settings_products' not in settings and 'native_home_website' not in home and 'Website Connections' in settings
for f in (r/'layout').glob('*.xml'):
 root=ET.parse(f).getroot()
 for el in root.iter('Button'):
  assert el.attrib.get(A+'layout_height')!='48dp',(f,el.attrib)
root=ET.parse(r/'layout/activity_native_controller.xml').getroot()
for b in root.iter('Button'):
 assert b.attrib['style']=='@style/NativeNavButton' and b.attrib[A+'layout_height']=='wrap_content'
print('PASS responsive XML button sizing, contrast, single dashboard product route, connection settings')
