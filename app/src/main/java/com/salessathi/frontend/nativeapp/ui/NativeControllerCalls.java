package com.salessathi.frontend.nativeapp.ui;
import com.salessathi.frontend.nativeapp.data.*;
import static com.salessathi.frontend.nativeapp.ui.NativeViews.dp;
import android.Manifest;
import android.app.*;
import android.content.pm.PackageManager;
import android.media.*;
import android.os.*;
import android.view.*;
import android.widget.*;
import org.json.*;
import org.webrtc.*;
import org.webrtc.audio.JavaAudioDeviceModule;
import java.util.*;
import java.util.concurrent.Callable;

/** Foreground pilot only. No recording, no background push, no AI microphone forwarding. */
final class NativeControllerCalls {
 static final int MIC=710;
 final NativeControllerActivity a;final Handler main=new Handler(Looper.getMainLooper());
 String device=UUID.randomUUID().toString(),role="",id=null,thread=null,state="idle";volatile String owner="";
 final Set<String> ignored=new HashSet<>();
 volatile long generation=0;long deadline=0,connectedAt=0,connectDeadline=0,disconnectedAt=0,localReadyAt=0;boolean remoteMediaSeen=false,localMediaSeen=false;
 boolean caller=false,waitingPermission=false,permissionAccepted=false,inFlight=false,localSent=false,remoteSet=false,connectedSent=false,muted=false,closing=false,statsPending=false;
 int failures=0; JSONObject row; Dialog dialog; LinearLayout pane; TextView status,clock,routeStatus; Button positive,end,mute,speakerButton,earpieceButton,systemButton;LinearLayout routeControls;final NativeAudioRoute audioRoute;ToneGenerator tone; boolean outgoingTone=false;
 PeerConnectionFactory factory;JavaAudioDeviceModule adm;PeerConnection pc;AudioSource source;org.webrtc.AudioTrack track;SessionDescription local;

 NativeControllerCalls(NativeControllerActivity a){this.a=a;audioRoute=new NativeAudioRoute(a,this::showRoute);}
 boolean available(){return a.data()!=null&&a.api.connected()&&a.isForeground();}
 String identity(){return a.api.callScope();}
 boolean same(long g){return g==generation&&identity().equals(owner)&&a.data()!=null&&!a.isDestroyed();}
 boolean active(){return dialog!=null||id!=null||waitingPermission;}
 void resume(){if(waitingPermission&&permissionAccepted){waitingPermission=false;permissionAccepted=false;startAfterPermission();}main.removeCallbacks(tick);main.post(tick);}
 void pause(){main.removeCallbacks(tick);audioRoute.stop();if(!waitingPermission&&active())finish("disconnect","Call closed because app left foreground.",false);else if(!waitingPermission){generation++;inFlight=false;}}
 void destroy(){main.removeCallbacksAndMessages(null);finish("disconnect","Call closed.",false);if(factory!=null){try{factory.dispose();}catch(Exception ignored){}factory=null;}if(adm!=null){try{adm.release();}catch(Exception ignored){}adm=null;}}
 void resetIdentity(){if(!identity().equals(owner)){localFinish(false);owner=identity();role="admin";device=UUID.randomUUID().toString();ignored.clear();}}
 void dial(String requested,String display){if(!available()||active()||a.isBusy())return;if(inFlight){a.notice("কল status refresh হচ্ছে, আবার চেষ্টা করুন।");return;}resetIdentity();
  if(!InboxPolicy.uuid(requested)){a.notice("Customer conversation বাছুন।");return;}
  owner=identity();role="admin";thread=requested;caller=true;state="ready";show(display,"সরাসরি internet call · voice recording নেই। গ্রাহকের Accept অপেক্ষা।");positive.setText("Call");positive.setVisibility(View.VISIBLE);positive.setOnClickListener(v->permission());end.setText("Cancel");
 }
 void showRoute(){if(dialog==null||routeControls==null||routeStatus==null)return;boolean active=audioRoute.running;routeControls.setVisibility(active?View.VISIBLE:View.GONE);routeStatus.setVisibility(active?View.VISIBLE:View.GONE);if(!active)return;routeStatus.setText(audioRoute.status());routeStatus.setContentDescription(audioRoute.status());speakerButton.setEnabled(audioRoute.hasSpeaker);earpieceButton.setEnabled(audioRoute.hasEarpiece);speakerButton.setContentDescription("Loudspeaker"+(audioRoute.hasSpeaker?"":" unavailable"));earpieceButton.setContentDescription("Handset earpiece"+(audioRoute.hasEarpiece?"":" unavailable"));speakerButton.setSelected(AudioRoutePolicy.success(AudioRoutePolicy.SPEAKER,audioRoute.actual,audioRoute.confirmed));earpieceButton.setSelected(AudioRoutePolicy.success(AudioRoutePolicy.EARPIECE,audioRoute.actual,audioRoute.confirmed));speakerButton.setBackground(bg(speakerButton.isSelected()?0xff11654f:0xff475569,12));earpieceButton.setBackground(bg(earpieceButton.isSelected()?0xff11654f:0xff475569,12));systemButton.setBackground(bg(0xff475569,12));}
 void permission(){if(waitingPermission||!available())return;if(inFlight){positive.setEnabled(false);long g=generation;main.postDelayed(()->{if(same(g)&&active()&&!"closed".equals(state))permission();},200);return;}positive.setEnabled(false);silence();status.setText("Microphone permission required…");if(a.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){waitingPermission=true;a.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},MIC);}else startAfterPermission();}
 void permissionResult(int request,int[] grants){if(request!=MIC||!waitingPermission)return;if(grants.length==0||grants[0]!=PackageManager.PERMISSION_GRANTED){waitingPermission=false;finish(null,"Microphone permission denied. No audio captured.",true);return;}permissionAccepted=true;if(a.isForeground()){waitingPermission=false;permissionAccepted=false;startAfterPermission();}}
 void startAfterPermission(){if(!available()||!active()){localFinish(false);return;}positive.setVisibility(View.GONE);status.setText(caller?"Starting call…":"Answering…");
   if(caller){id=UUID.randomUUID().toString();state="starting";final String ci=id,ct=thread,d=device;rpc(()->a.api.callCreate(ci,ct,d),v->{JSONObject r=object(v);if(!HumanCallPolicy.exact(r,ci,ct)||!r.optBoolean("mine")||!role.equals(r.optString("direction"))){finish("disconnect","Call unavailable.",true);return;}thread=r.optString("thread_id");sync(r);},e->finish("disconnect","Call could not start.",true));}
   else {state="starting";String ci=id;action("accept",null,v->{JSONObject r=object(v);if(!HumanCallPolicy.winner(r,ci)){finish(null,"Call already taken or expired.",true);return;}sync(r);},e->finish(null,"Call no longer ringing.",true));}
 }
 JSONObject object(Object o){return o instanceof JSONObject?(JSONObject)o:null;}
 void show(String title,String subtitle){if(dialog!=null)dialog.dismiss();dialog=new Dialog(a);pane=col();pane.setPadding(dp(a,22),dp(a,22),dp(a,22),dp(a,18));pane.setBackground(bg(0xff123a31,20));
  TextView mark=textLabel(pane,"SALESSATHI CALL",13,0xffffdcba,true);mark.setGravity(Gravity.CENTER);TextView icon=textLabel(pane,"☎",48,0xffffffff,true);icon.setGravity(Gravity.CENTER);TextView name=textLabel(pane,title,22,0xffffffff,true);name.setGravity(Gravity.CENTER);TextView sub=textLabel(pane,subtitle,13,0xffe2e8f0,false);sub.setGravity(Gravity.CENTER);
  clock=textLabel(pane,"00:00",34,0xffffffff,true);clock.setGravity(Gravity.CENTER);status=textLabel(pane,"Ready",14,0xffe2e8f0,true);status.setGravity(Gravity.CENTER);
  positive=plain("Accept",0xff11654f);section(pane,positive);positive.setVisibility(View.GONE);mute=plain("Mute",0xff475569);section(pane,mute);mute.setVisibility(View.GONE);mute.setOnClickListener(v->{if(track!=null){muted=!muted;track.setEnabled(!muted);mute.setText(muted?"Unmute":"Mute");}});routeControls=rowLayout();speakerButton=plain("Speaker",0xff475569);earpieceButton=plain("Earpiece",0xff475569);systemButton=plain("System",0xff475569);weighted(routeControls,speakerButton);weighted(routeControls,earpieceButton);weighted(routeControls,systemButton);section(pane,routeControls);routeStatus=textLabel(pane,"Audio route · device default",12,0xffe2e8f0,false);routeStatus.setGravity(Gravity.CENTER);routeControls.setVisibility(View.GONE);routeStatus.setVisibility(View.GONE);speakerButton.setOnClickListener(v->audioRoute.select(AudioRoutePolicy.SPEAKER));earpieceButton.setOnClickListener(v->audioRoute.select(AudioRoutePolicy.EARPIECE));systemButton.setOnClickListener(v->audioRoute.select(AudioRoutePolicy.UNKNOWN));
  end=plain("End call",0xff963c31);section(pane,end);end.setOnClickListener(v->{if("incoming".equals(state)){String ci=id;if(ignored.size()>=100)ignored.clear();ignored.add(ci);finish("decline","Declined.",false);}else finish(id==null?null:"end","Call ended.",false);});dialog.setContentView(pane);dialog.setCancelable(false);dialog.show();if(dialog.getWindow()!=null){dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);dialog.getWindow().setBackgroundDrawableResource(android.R.color.transparent);dialog.getWindow().setLayout(Math.min(a.getResources().getDisplayMetrics().widthPixels-dp(a,24),dp(a,440)),ViewGroup.LayoutParams.WRAP_CONTENT);}
 }
 Button plain(String label,int color){Button b=new Button(a);b.setText(label);b.setAllCaps(false);b.setTextColor(0xffffffff);b.setMinHeight(dp(a,48));b.setBackground(bg(color,12));return b;}
 void incoming(JSONObject r){id=r.optString("id");thread=r.optString("thread_id");caller=false;row=r;state="incoming";deadline=SystemClock.elapsedRealtime()+HumanCallPolicy.duration(r,"ring_until");show(a.inbox.displayName(thread)+" কল করছেন","সরাসরি internet call · voice recording নেই");status.setText("Incoming call…");positive.setVisibility(View.VISIBLE);positive.setOnClickListener(v->permission());end.setText("Decline");ring(false);}
 void ring(boolean outgoing){if(tone!=null&&outgoingTone==outgoing)return;silence();outgoingTone=outgoing;try{tone=new ToneGenerator(AudioManager.STREAM_RING,65);main.post(ringCycle);}catch(Exception ignored){tone=null;}}
 final Runnable ringCycle=new Runnable(){public void run(){if(tone==null)return;try{tone.startTone(outgoingTone?ToneGenerator.TONE_SUP_RINGTONE:ToneGenerator.TONE_CDMA_ALERT_CALL_GUARD,900);}catch(Exception ignored){}main.postDelayed(this,2400);}};
 void silence(){main.removeCallbacks(ringCycle);if(tone!=null){try{tone.stopTone();tone.release();}catch(Exception ignored){}tone=null;}}
 interface Done {void accept(Object v);}interface Fail {void accept(Exception e);}
 void rpc(Callable<Object> work,Done ok,Fail err){if(inFlight)return;inFlight=true;long g=generation;String expected=owner;
   try{a.callIo(()->{try{if(!expected.equals(identity())||!same(g)||!a.isForeground())throw new java.io.IOException("Call scope changed or app left foreground");Object value=work.call();main.post(()->{if(!same(g)||!expected.equals(owner))return;inFlight=false;if(!a.isForeground()&&!waitingPermission)return;ok.accept(value);});}catch(Exception e){main.post(()->{if(!same(g)||!expected.equals(owner))return;inFlight=false;if(!a.api.connected()){a.handleCallRevocation();return;}err.accept(e);});}});}catch(Exception e){inFlight=false;err.accept(e);}
 }
 void action(String kind,JSONObject desc,Done done,Fail fail){String call=id,d=device;rpc(()->a.api.callAction(call,d,kind,desc),done,fail);}
 void poll(){String call=id,d=device;rpc(()->a.api.callPoll(call,d),value->{failures=0;JSONObject r=object(value);if(id==null){if(a.isForeground()&&HumanCallPolicy.incoming(r,role)&&!ignored.contains(r.optString("id")))incoming(r);return;}if(!HumanCallPolicy.exact(r,id,thread)){finish(null,"Call no longer available.",true);return;}sync(r);},e->{if(id!=null&&++failures>=3)finish("disconnect","Connection lost.",true);});}
 void sync(JSONObject r){row=r;String phase=r.optString("phase");deadline=SystemClock.elapsedRealtime()+HumanCallPolicy.duration(r,"ring_until");
   if("ended".equals(phase)){finish(null,"Call "+r.optString("outcome","ended").replace('_',' ')+".",true);return;}
   if("ringing".equals(phase)){if(caller){state="ringing";ring(true);status.setText("Ringing…");}else if(!HumanCallPolicy.incoming(r,role))finish(null,"কলের উত্তর দেওয়ার সময় শেষ।",true);return;}
   if("ai".equals(phase)){finish(null,"AI কলটি গ্রহণ করেছে।",true);return;}
   if(!HumanCallPolicy.winner(r,id)){finish(null,"Another device answered.",true);return;}
   silence();state="human";status.setText(connectedAt>0?"Peer connected · audio not yet verified":"Connecting human call…");if(pc==null)startPeer();if(pc!=null&&!remoteSet){JSONObject d=r.optJSONObject(caller?"answer":"offer");if(HumanCallPolicy.description(d,caller?"answer":"offer")){remoteSet=true;setRemote(d);}}
 }
 void startPeer(){try{if(a.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)throw new SecurityException("Mic denied");long g=generation;connectDeadline=SystemClock.elapsedRealtime()+26000;
   if(factory==null){PeerConnectionFactory.initialize(PeerConnectionFactory.InitializationOptions.builder(a.getApplicationContext()).createInitializationOptions());adm=JavaAudioDeviceModule.builder(a.getApplicationContext()).createAudioDeviceModule();factory=PeerConnectionFactory.builder().setAudioDeviceModule(adm).createPeerConnectionFactory();}
   audioRoute.begin();
   PeerConnection.RTCConfiguration cfg=new PeerConnection.RTCConfiguration(Collections.singletonList(PeerConnection.IceServer.builder("stun:stun.cloudflare.com:3478").createIceServer()));cfg.sdpSemantics=PeerConnection.SdpSemantics.UNIFIED_PLAN;
   pc=factory.createPeerConnection(cfg,new PeerConnection.Observer(){
    public void onSignalingChange(PeerConnection.SignalingState s){}
    public void onIceConnectionChange(PeerConnection.IceConnectionState s){main.post(()->{if(!same(g)||pc==null)return;if(s==PeerConnection.IceConnectionState.CONNECTED||s==PeerConnection.IceConnectionState.COMPLETED){disconnectedAt=0;audioRoute.media(true);if(connectedAt==0){connectedAt=SystemClock.elapsedRealtime();status.setText("Peer connected · checking incoming audio");mute.setVisibility(View.VISIBLE);}}else if(s==PeerConnection.IceConnectionState.DISCONNECTED){disconnectedAt=SystemClock.elapsedRealtime();audioRoute.media(false);status.setText("Network disconnected…");}else if(s==PeerConnection.IceConnectionState.FAILED)finish("disconnect","Could not connect across networks.",true);});}
    public void onIceConnectionReceivingChange(boolean x){}
    public void onIceGatheringChange(PeerConnection.IceGatheringState s){if(s==PeerConnection.IceGatheringState.COMPLETE)main.post(()->{if(same(g))sendLocal();});}
    public void onIceCandidate(IceCandidate c){}public void onIceCandidatesRemoved(IceCandidate[] c){}public void onAddStream(MediaStream s){}public void onRemoveStream(MediaStream s){}public void onDataChannel(DataChannel d){d.close();}public void onRenegotiationNeeded(){}public void onAddTrack(RtpReceiver r,MediaStream[] streams){}
   });if(pc==null)throw new IllegalStateException("Peer unavailable");source=factory.createAudioSource(new MediaConstraints());track=factory.createAudioTrack("salessathi-audio",source);track.setEnabled(true);pc.addTrack(track,Collections.singletonList("salessathi-audio"));if(caller)pc.createOffer(new Sdp(g,true),new MediaConstraints());
 }catch(Throwable e){finish("disconnect","Native audio could not initialize. Use text Inbox.",true);}}
 void setRemote(JSONObject d){long g=generation;try{pc.setRemoteDescription(new Sdp(g,false),new SessionDescription(SessionDescription.Type.fromCanonicalForm(d.optString("type")),d.optString("sdp")));}catch(Exception e){finish("disconnect","Session description rejected.",true);}}
 final class Sdp implements SdpObserver{final long g;final boolean making;Sdp(long g,boolean making){this.g=g;this.making=making;}
  public void onCreateSuccess(SessionDescription s){main.post(()->{if(!same(g)||pc==null)return;local=s;pc.setLocalDescription(new Sdp(g,true),s);});}
  public void onSetSuccess(){main.post(()->{if(!same(g)||pc==null)return;if(making){localReadyAt=SystemClock.elapsedRealtime()+4500;if(pc.iceGatheringState()==PeerConnection.IceGatheringState.COMPLETE)sendLocal();main.postDelayed(()->{if(same(g))sendLocal();},4500);}else if(!caller)pc.createAnswer(new Sdp(g,true),new MediaConstraints());});}
  public void onCreateFailure(String e){main.post(()->{if(same(g))finish("disconnect","Unable to negotiate audio.",true);});}
  public void onSetFailure(String e){onCreateFailure(e);}
 }
 void sendLocal(){if(pc==null||localSent||inFlight||local==null)return;SessionDescription d=pc.getLocalDescription();if(d==null)return;String type=caller?"offer":"answer";JSONObject s;try{s=ControllerApi.obj("type",type,"sdp",d.description);}catch(JSONException e){finish("disconnect","Audio description unavailable.",true);return;}if(!HumanCallPolicy.description(s,type)){finish("disconnect","Invalid audio-only session.",true);return;}localSent=true;action(type,s,v->{JSONObject r=object(v);if(r!=null)sync(r);},e->{localSent=false;});}
 void audioStats(){if(pc==null||statsPending)return;long g=generation;statsPending=true;try{pc.getStats(r->main.post(()->{if(!same(g)||pc==null)return;statsPending=false;boolean in=false,out=false;
  for(RTCStats stat:r.getStatsMap().values()){Map<String,Object> m=stat.getMembers();if(!"audio".equals(String.valueOf(m.get("kind")))&&!"audio".equals(String.valueOf(m.get("mediaType"))))continue;
   try{if("inbound-rtp".equals(stat.getType()))in|=Double.parseDouble(String.valueOf(m.get("bytesReceived")))>0;else if("outbound-rtp".equals(stat.getType()))out|=Double.parseDouble(String.valueOf(m.get("bytesSent")))>0;}catch(Exception ignored){}}
  remoteMediaSeen|=in;localMediaSeen|=out;status.setText(remoteMediaSeen&&localMediaSeen?"Peer connected · audio packets both ways (audibility unverified)":connectedAt>0&&SystemClock.elapsedRealtime()-connectedAt>7000?"Audio packets missing · microphone/network check":"Peer connected · checking audio packets");
 }));}catch(Exception e){statsPending=false;}}
 final Runnable tick=new Runnable(){public void run(){if(a.isDestroyed())return;if(!a.isForeground()){return;}if(a.data()==null||!a.api.connected()){if(active())localFinish(false);a.handleCallRevocation();main.postDelayed(this,1000);return;}resetIdentity();
   if(active()&&dialog!=null&&clock!=null){long secs=connectedAt>0?Math.max(0,(SystemClock.elapsedRealtime()-connectedAt)/1000):Math.max(0,(deadline-SystemClock.elapsedRealtime()+999)/1000);clock.setText(String.format(Locale.US,"%02d:%02d",secs/60,secs%60));}
   if(audioRoute.running)audioRoute.refresh();if(pc!=null&&connectedAt==0&&SystemClock.elapsedRealtime()>connectDeadline){finish("disconnect","Could not connect across these networks.",true);}
   if(disconnectedAt>0&&SystemClock.elapsedRealtime()-disconnectedAt>5000)finish("disconnect","Connection lost.",true);
   if(available()&&!a.isBusy()&&!inFlight&&!waitingPermission&&!"ready".equals(state)&&!"starting".equals(state)&&!"closed".equals(state)){
      if(pc!=null&&local!=null&&!localSent&&localReadyAt>0&&(pc.iceGatheringState()==PeerConnection.IceGatheringState.COMPLETE||SystemClock.elapsedRealtime()>=localReadyAt))sendLocal();
      if(connectedAt>0&&remoteMediaSeen&&localMediaSeen&&!connectedSent&&!inFlight){connectedSent=true;action("connected",null,v->{},e->connectedSent=false);}if(connectedAt>0)audioStats();if(!inFlight)poll();
   }main.postDelayed(this,active()?1000:2000);
 }};
 void finish(String action,String message,boolean showEnd){String ci=id,d=device,account=owner;boolean allowed=ci!=null&&a.data()!=null&&identity().equals(account);localFinish(showEnd);a.inbox.callEnded();if(showEnd&&dialog!=null){status.setText(message);end.setText("Close");end.setOnClickListener(v->localFinish(false));}
  if(allowed&&action!=null){try{a.callIo(()->{try{if(a.api.connected()&&account.equals(identity()))a.api.callAction(ci,d,action,null);}catch(Exception ignored){}});}catch(Exception ignored){}}}
 void localFinish(boolean retainDialog){generation++;inFlight=false;waitingPermission=false;permissionAccepted=false;silence();try{if(track!=null)track.setEnabled(false);}catch(Exception ignored){}try{if(pc!=null){pc.close();pc.dispose();}}catch(Exception ignored){}pc=null;try{if(track!=null)track.dispose();}catch(Exception ignored){}track=null;try{if(source!=null)source.dispose();}catch(Exception ignored){}source=null;audioRoute.stop();id=null;thread=null;row=null;local=null;localSent=remoteSet=connectedSent=muted=statsPending=false;connectedAt=disconnectedAt=connectDeadline=deadline=localReadyAt=0;remoteMediaSeen=localMediaSeen=false;failures=0;state=retainDialog?"closed":"idle";if(retainDialog&&dialog!=null){positive.setVisibility(View.GONE);mute.setVisibility(View.GONE);if(routeControls!=null)routeControls.setVisibility(View.GONE);if(routeStatus!=null)routeStatus.setVisibility(View.GONE);}else if(dialog!=null){dialog.dismiss();dialog=null;}}
 private LinearLayout col(){LinearLayout x=new LinearLayout(a);x.setOrientation(LinearLayout.VERTICAL);return x;}
 private LinearLayout rowLayout(){LinearLayout x=new LinearLayout(a);x.setOrientation(LinearLayout.HORIZONTAL);return x;}
 private android.graphics.drawable.GradientDrawable bg(int color,int radius){android.graphics.drawable.GradientDrawable d=new android.graphics.drawable.GradientDrawable();d.setColor(color);d.setCornerRadius(dp(a,radius));return d;}
 private TextView textLabel(LinearLayout box,String value,int size,int color,boolean bold){TextView t=new TextView(a);t.setText(value);t.setTextSize(size);t.setTextColor(color);if(bold)t.setTypeface(android.graphics.Typeface.DEFAULT,android.graphics.Typeface.BOLD);section(box,t);return t;}
 private void section(LinearLayout box,View v){LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,-2);lp.bottomMargin=dp(a,6);box.addView(v,lp);}
 private void weighted(LinearLayout box,View v){LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(0,-2,1);lp.setMargins(dp(a,2),0,dp(a,2),0);box.addView(v,lp);}
}
