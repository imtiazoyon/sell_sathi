"""Catch new client RPCs not present in real Android HTTPS transport policy."""
from pathlib import Path
import re
root=Path('app/src/main/java/com/salessathi/frontend/nativeapp/data')
api=(root/'ControllerApi.java').read_text()
pol=(root/'TransportPolicy.java').read_text()
market=set(re.findall(r'"([a-z][a-z0-9_]+)"',re.search(r'Set<String> MARKET=.*?Arrays.asList\((.*?)\)\);',pol,re.S).group(1)))
main=set(re.findall(r'"([a-z][a-z0-9_]+)"',re.search(r'Set<String> MAIN=.*?Arrays.asList\((.*?)\)\);',pol,re.S).group(1)))
used_market=set(re.findall(r'marketCall\("([a-z][a-z0-9_]+)"',api))
used_market |= set(re.findall(r'"([a-z][a-z0-9_]+)"',re.search(r'Set<String> READS=.*?Arrays.asList\((.*?)\)\);',api,re.S).group(1)))
used_main=set(re.findall(r'originalShopRule\("([a-z][a-z0-9_]+)"',api))
assert used_market<=market, sorted(used_market-market)
assert used_main<=main, sorted(used_main-main)
assert not market&main
assert not {'market_human_call_ai','market_ai_claim','market_ai_complete','controller_ai_usage_record','market_human_call_expire','controller_staff_portal'}&market
print('PASS real HTTPS RPC allowlist covers',len(used_market),'Market client operations;',len(used_main),'original-shop operations; no AI writer/pilot mint/privileged staff portal.')
