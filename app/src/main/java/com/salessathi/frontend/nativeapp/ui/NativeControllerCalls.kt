package com.salessathi.frontend.nativeapp.ui

import com.salessathi.frontend.nativeapp.data.*
import com.salessathi.frontend.nativeapp.ui.NativeViews.dp
import android.Manifest
import android.app.Dialog
import android.content.pm.PackageManager
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.media.AudioManager
import android.media.ToneGenerator
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.*
import android.widget.*
import org.json.*
import org.webrtc.*
import org.webrtc.audio.JavaAudioDeviceModule
import java.util.Locale
import java.util.UUID
import java.util.concurrent.Callable

/** Foreground-only owner human calling, scoped to the verified Controller account. */
class NativeControllerCalls(@JvmField val a:NativeControllerActivity){
 companion object{const val MIC=710}
 @JvmField val main=Handler(Looper.getMainLooper())
 @JvmField var device=UUID.randomUUID().toString()
 @JvmField var role=""
 @JvmField var id:String?=null
 @JvmField var thread:String?=null
 @JvmField var state="idle"
 @JvmField @Volatile var owner=""
 @JvmField val ignored:MutableSet<String?> = HashSet()
 @JvmField @Volatile var generation=0L
 @JvmField var deadline=0L
 @JvmField var connectedAt=0L
 @JvmField var connectDeadline=0L
 @JvmField var disconnectedAt=0L
 @JvmField var localReadyAt=0L
 @JvmField var remoteMediaSeen=false
 @JvmField var localMediaSeen=false
 @JvmField var caller=false
 @JvmField var waitingPermission=false
 @JvmField var permissionAccepted=false
 @JvmField var inFlight=false
 @JvmField var localSent=false
 @JvmField var remoteSet=false
 @JvmField var connectedSent=false
 @JvmField var muted=false
 @JvmField var closing=false
 @JvmField var statsPending=false
 @JvmField var failures=0
 @JvmField var row:JSONObject?=null
 @JvmField var dialog:Dialog?=null
 @JvmField var pane:LinearLayout?=null
 @JvmField var status:TextView?=null
 @JvmField var clock:TextView?=null
 @JvmField var routeStatus:TextView?=null
 @JvmField var positive:Button?=null
 @JvmField var end:Button?=null
 @JvmField var mute:Button?=null
 @JvmField var speakerButton:Button?=null
 @JvmField var earpieceButton:Button?=null
 @JvmField var systemButton:Button?=null
 @JvmField var routeControls:LinearLayout?=null
 @JvmField val audioRoute=NativeAudioRoute(a,this::showRoute)
 @JvmField var tone:ToneGenerator?=null
 @JvmField var outgoingTone=false
 @JvmField var factory:PeerConnectionFactory?=null
 @JvmField var adm:JavaAudioDeviceModule?=null
 @JvmField var pc:PeerConnection?=null
 @JvmField var source:AudioSource?=null
 @JvmField var track:AudioTrack?=null
 @JvmField var local:SessionDescription?=null
 fun available()=a.data()!=null&&a.api.connected()&&a.isForeground()
 fun identity()=a.api.callScope()
 fun same(g:Long)=g==generation&&identity()==owner&&a.data()!=null&&!a.isDestroyed
 fun active()=dialog!=null||id!=null||waitingPermission
 fun resume(){if(waitingPermission&&permissionAccepted){waitingPermission=false;permissionAccepted=false;startAfterPermission()};main.removeCallbacks(tick);main.post(tick)}
 fun pause(){main.removeCallbacks(tick);audioRoute.stop();if(!waitingPermission&&active())finish("disconnect","Call closed because app left foreground.",false)else if(!waitingPermission){generation++;inFlight=false}}
 fun destroy(){main.removeCallbacksAndMessages(null);finish("disconnect","Call closed.",false);try{factory?.dispose()}catch(_:Exception){};factory=null;try{adm?.release()}catch(_:Exception){};adm=null}
 fun resetIdentity(){if(identity()!=owner){localFinish(false);owner=identity();role="admin";device=UUID.randomUUID().toString();ignored.clear()}}
 fun dial(requested:String?,display:String?){
  if(!available()||active()||a.isBusy())return;if(inFlight){a.notice("কল status refresh হচ্ছে, আবার চেষ্টা করুন।");return};resetIdentity()
  if(!InboxPolicy.uuid(requested)){a.notice("Customer conversation বাছুন।");return}
  owner=identity();role="admin";thread=requested;caller=true;state="ready";show(display,"সরাসরি internet call · voice recording নেই। গ্রাহকের Accept অপেক্ষা।")
  positive?.apply{text="Call";visibility=View.VISIBLE;setOnClickListener{permission()}};end?.text="Cancel"
 }
 fun showRoute(){
  val controls=routeControls?:return;val route=routeStatus?:return;if(dialog==null)return;val active=audioRoute.running
  controls.visibility=if(active)View.VISIBLE else View.GONE;route.visibility=if(active)View.VISIBLE else View.GONE;if(!active)return
  route.text=audioRoute.status();route.contentDescription=audioRoute.status()
  speakerButton?.apply{isEnabled=audioRoute.hasSpeaker;contentDescription="Loudspeaker"+if(audioRoute.hasSpeaker)"" else " unavailable";isSelected=AudioRoutePolicy.success(AudioRoutePolicy.SPEAKER,audioRoute.actual,audioRoute.confirmed);background=bg(if(isSelected)0xff11654f.toInt()else 0xff475569.toInt(),12)}
  earpieceButton?.apply{isEnabled=audioRoute.hasEarpiece;contentDescription="Handset earpiece"+if(audioRoute.hasEarpiece)"" else " unavailable";isSelected=AudioRoutePolicy.success(AudioRoutePolicy.EARPIECE,audioRoute.actual,audioRoute.confirmed);background=bg(if(isSelected)0xff11654f.toInt()else 0xff475569.toInt(),12)}
  systemButton?.background=bg(0xff475569.toInt(),12)
 }
 fun permission(){
  if(waitingPermission||!available())return
  if(inFlight){positive?.isEnabled=false;val g=generation;main.postDelayed({if(same(g)&&active()&&state!="closed")permission()},200);return}
  positive?.isEnabled=false;silence();status?.text="Microphone permission required…"
  if(a.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){waitingPermission=true;a.requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO),MIC)}else startAfterPermission()
 }
 fun permissionResult(request:Int,grants:IntArray){if(request!=MIC||!waitingPermission)return;if(grants.isEmpty()||grants[0]!=PackageManager.PERMISSION_GRANTED){waitingPermission=false;finish(null,"Microphone permission denied. No audio captured.",true);return};permissionAccepted=true;if(a.isForeground()){waitingPermission=false;permissionAccepted=false;startAfterPermission()}}
 fun startAfterPermission(){
  if(!available()||!active()){localFinish(false);return};positive?.visibility=View.GONE;status?.text=if(caller)"Starting call…"else "Answering…"
  if(caller){
   val ci=UUID.randomUUID().toString();id=ci;state="starting";val ct=thread?:run{finish("disconnect","Call unavailable.",true);return};val d=device
   rpc({a.api.callCreate(ci,ct,d)},Done{v->val r=`object`(v);if(r==null||!HumanCallPolicy.exact(r,ci,ct)||!r.optBoolean("mine")||role!=r.optString("direction")){finish("disconnect","Call unavailable.",true);return@Done};thread=r.optString("thread_id");sync(r)},Fail{finish("disconnect","Call could not start.",true)})
  }else{state="starting";val ci=id;action("accept",null,Done{v->val r=`object`(v);if(r==null||ci==null||!HumanCallPolicy.winner(r,ci)){finish(null,"Call already taken or expired.",true);return@Done};sync(r)},Fail{finish(null,"Call no longer ringing.",true)})}
 }
 fun `object`(o:Any?):JSONObject?=o as? JSONObject
 fun show(title:String?,subtitle:String){
  dialog?.dismiss();val d=Dialog(a);dialog=d;val box=col();pane=box;box.setPadding(dp(a,22),dp(a,22),dp(a,22),dp(a,18));box.background=bg(0xff123a31.toInt(),20)
  textLabel(box,"SALESSATHI CALL",13,0xffffdcba.toInt(),true).gravity=Gravity.CENTER
  textLabel(box,"☎",48,0xffffffff.toInt(),true).gravity=Gravity.CENTER
  textLabel(box,title,22,0xffffffff.toInt(),true).gravity=Gravity.CENTER
  textLabel(box,subtitle,13,0xffe2e8f0.toInt(),false).gravity=Gravity.CENTER
  clock=textLabel(box,"00:00",34,0xffffffff.toInt(),true).apply{gravity=Gravity.CENTER}
  status=textLabel(box,"Ready",14,0xffe2e8f0.toInt(),true).apply{gravity=Gravity.CENTER}
  val accept=plain("Accept",0xff11654f.toInt());positive=accept;section(box,accept);accept.visibility=View.GONE
  val m=plain("Mute",0xff475569.toInt());mute=m;section(box,m);m.visibility=View.GONE;m.setOnClickListener{val t=track;if(t!=null){muted=!muted;t.setEnabled(!muted);m.text=if(muted)"Unmute"else "Mute"}}
  val controls=rowLayout();routeControls=controls
  val speaker=plain("Speaker",0xff475569.toInt());speakerButton=speaker;val ear=plain("Earpiece",0xff475569.toInt());earpieceButton=ear;val sys=plain("System",0xff475569.toInt());systemButton=sys
  weighted(controls,speaker);weighted(controls,ear);weighted(controls,sys);section(box,controls)
  routeStatus=textLabel(box,"Audio route · device default",12,0xffe2e8f0.toInt(),false).apply{gravity=Gravity.CENTER;visibility=View.GONE};controls.visibility=View.GONE
  speaker.setOnClickListener{audioRoute.select(AudioRoutePolicy.SPEAKER)};ear.setOnClickListener{audioRoute.select(AudioRoutePolicy.EARPIECE)};sys.setOnClickListener{audioRoute.select(AudioRoutePolicy.UNKNOWN)}
  val endControl=plain("End call",0xff963c31.toInt());end=endControl;section(box,endControl)
  endControl.setOnClickListener{if(state=="incoming"){if(ignored.size>=100)ignored.clear();ignored.add(id);finish("decline","Declined.",false)}else finish(if(id==null)null else "end","Call ended.",false)}
  d.setContentView(box);d.setCancelable(false);d.show();d.window?.apply{addFlags(WindowManager.LayoutParams.FLAG_SECURE);setBackgroundDrawableResource(android.R.color.transparent);setLayout(minOf(a.resources.displayMetrics.widthPixels-dp(a,24),dp(a,440)),ViewGroup.LayoutParams.WRAP_CONTENT)}
 }
 fun plain(label:String,color:Int):Button=Button(a).apply{text=label;setAllCaps(false);setTextColor(0xffffffff.toInt());minHeight=dp(a,48);background=bg(color,12)}
 fun incoming(r:JSONObject){
  id=r.optString("id");thread=r.optString("thread_id");caller=false;row=r;state="incoming";deadline=SystemClock.elapsedRealtime()+HumanCallPolicy.duration(r,"ring_until")
  show(a.inbox.displayName(thread)+" কল করছেন","সরাসরি internet call · voice recording নেই");status?.text="Incoming call…";positive?.apply{visibility=View.VISIBLE;setOnClickListener{permission()}};end?.text="Decline";ring(false)
 }
 fun ring(outgoing:Boolean){if(tone!=null&&outgoingTone==outgoing)return;silence();outgoingTone=outgoing;try{tone=ToneGenerator(AudioManager.STREAM_RING,65);main.post(ringCycle)}catch(_:Exception){tone=null}}
 @JvmField val ringCycle:Runnable=object:Runnable{override fun run(){val t=tone?:return;try{t.startTone(if(outgoingTone)ToneGenerator.TONE_SUP_RINGTONE else ToneGenerator.TONE_CDMA_ALERT_CALL_GUARD,900)}catch(_:Exception){};main.postDelayed(this,2400)}}
 fun silence(){main.removeCallbacks(ringCycle);try{tone?.let{it.stopTone();it.release()}}catch(_:Exception){};tone=null}
 fun interface Done{fun accept(v:Any?)}
 fun interface Fail{fun accept(e:Exception)}
 fun rpc(work:Callable<Any?>,ok:Done,err:Fail){
  if(inFlight)return;inFlight=true;val g=generation;val expected=owner
  try{a.callIo{
   try{if(expected!=identity()||!same(g)||!a.isForeground())throw java.io.IOException("Call scope changed or app left foreground")
    val value=work.call();main.post{if(!same(g)||expected!=owner)return@post;inFlight=false;if(!a.isForeground()&&!waitingPermission)return@post;ok.accept(value)}
   }catch(e:Exception){main.post{if(!same(g)||expected!=owner)return@post;inFlight=false;if(!a.api.connected()){a.handleCallRevocation();return@post};err.accept(e)}}
  }}catch(e:Exception){inFlight=false;err.accept(e)}
 }
 fun action(kind:String,desc:JSONObject?,done:Done,fail:Fail){val call=id;val d=device;rpc({a.api.callAction(call?:throw java.io.IOException("Call unavailable."),d,kind,desc)},done,fail)}
 fun poll(){
  val call=id;val d=device
  rpc({a.api.callPoll(call,d)},Done{value->failures=0;val r=`object`(value);val ci=id
   if(ci==null){if(a.isForeground()&&r!=null&&HumanCallPolicy.incoming(r,role)&&!ignored.contains(r.optString("id")))incoming(r);return@Done}
   if(r==null||!HumanCallPolicy.exact(r,ci,thread)){finish(null,"Call no longer available.",true);return@Done};sync(r)
  },Fail{if(id!=null){failures++;if(failures>=3)finish("disconnect","Connection lost.",true)}})
 }
 fun sync(r:JSONObject){
  row=r;val phase=r.optString("phase");deadline=SystemClock.elapsedRealtime()+HumanCallPolicy.duration(r,"ring_until")
  if(phase=="ended"){finish(null,"Call "+r.optString("outcome","ended").replace('_',' ')+".",true);return}
  if(phase=="ringing"){if(caller){state="ringing";ring(true);status?.text="Ringing…"}else if(!HumanCallPolicy.incoming(r,role))finish(null,"কলের উত্তর দেওয়ার সময় শেষ।",true);return}
  if(phase=="ai"){finish(null,"AI কলটি গ্রহণ করেছে।",true);return}
  val ci=id;if(ci==null||!HumanCallPolicy.winner(r,ci)){finish(null,"Another device answered.",true);return}
  silence();state="human";status?.text=if(connectedAt>0)"Peer connected · audio not yet verified"else "Connecting human call…";if(pc==null)startPeer()
  if(pc!=null&&!remoteSet){val type=if(caller)"answer"else "offer";val d=r.optJSONObject(type);if(d!=null&&HumanCallPolicy.description(d,type)){remoteSet=true;setRemote(d)}}
 }
 fun startPeer(){
  try{
   if(a.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)throw SecurityException("Mic denied")
   val g=generation;connectDeadline=SystemClock.elapsedRealtime()+26000
   if(factory==null){PeerConnectionFactory.initialize(PeerConnectionFactory.InitializationOptions.builder(a.applicationContext).createInitializationOptions());val module=JavaAudioDeviceModule.builder(a.applicationContext).createAudioDeviceModule();adm=module;factory=PeerConnectionFactory.builder().setAudioDeviceModule(module).createPeerConnectionFactory()}
   val f=factory?:throw IllegalStateException("Peer factory unavailable")
   audioRoute.begin()
   val cfg=PeerConnection.RTCConfiguration(listOf(PeerConnection.IceServer.builder("stun:stun.cloudflare.com:3478").createIceServer()));cfg.sdpSemantics=PeerConnection.SdpSemantics.UNIFIED_PLAN
   val peer=f.createPeerConnection(cfg,object:PeerConnection.Observer{
    override fun onSignalingChange(s:PeerConnection.SignalingState){}
    override fun onIceConnectionChange(s:PeerConnection.IceConnectionState){main.post{if(!same(g)||pc==null)return@post;when(s){
      PeerConnection.IceConnectionState.CONNECTED,PeerConnection.IceConnectionState.COMPLETED->{disconnectedAt=0;audioRoute.media(true);if(connectedAt==0L){connectedAt=SystemClock.elapsedRealtime();status?.text="Peer connected · checking incoming audio";mute?.visibility=View.VISIBLE}}
      PeerConnection.IceConnectionState.DISCONNECTED->{disconnectedAt=SystemClock.elapsedRealtime();audioRoute.media(false);status?.text="Network disconnected…"}
      PeerConnection.IceConnectionState.FAILED->finish("disconnect","Could not connect across networks.",true)
      else->{}
    }}}
    override fun onIceConnectionReceivingChange(x:Boolean){}
    override fun onIceGatheringChange(s:PeerConnection.IceGatheringState){if(s==PeerConnection.IceGatheringState.COMPLETE)main.post{if(same(g))sendLocal()}}
    override fun onIceCandidate(c:IceCandidate){}
    override fun onIceCandidatesRemoved(c:Array<IceCandidate>){}
    override fun onAddStream(s:MediaStream){}
    override fun onRemoveStream(s:MediaStream){}
    override fun onDataChannel(d:DataChannel){d.close()}
    override fun onRenegotiationNeeded(){}
    override fun onAddTrack(r:RtpReceiver,streams:Array<MediaStream>){}
   })?:throw IllegalStateException("Peer unavailable")
   pc=peer;val src=f.createAudioSource(MediaConstraints());source=src;val t=f.createAudioTrack("salessathi-audio",src);track=t;t.setEnabled(true);peer.addTrack(t,listOf("salessathi-audio"));if(caller)peer.createOffer(Sdp(g,true),MediaConstraints())
  }catch(_:Throwable){finish("disconnect","Native audio could not initialize. Use text Inbox.",true)}
 }
 fun setRemote(d:JSONObject){val g=generation;try{pc?.setRemoteDescription(Sdp(g,false),SessionDescription(SessionDescription.Type.fromCanonicalForm(d.optString("type")),d.optString("sdp")))}catch(_:Exception){finish("disconnect","Session description rejected.",true)}}
 inner class Sdp(@JvmField val g:Long,@JvmField val making:Boolean):SdpObserver{
  override fun onCreateSuccess(s:SessionDescription){main.post{if(!same(g)||pc==null)return@post;local=s;pc?.setLocalDescription(Sdp(g,true),s)}}
  override fun onSetSuccess(){main.post{if(!same(g)||pc==null)return@post;if(making){localReadyAt=SystemClock.elapsedRealtime()+4500;if(pc?.iceGatheringState()==PeerConnection.IceGatheringState.COMPLETE)sendLocal();main.postDelayed({if(same(g))sendLocal()},4500)}else if(!caller)pc?.createAnswer(Sdp(g,true),MediaConstraints())}}
  override fun onCreateFailure(e:String){main.post{if(same(g))finish("disconnect","Unable to negotiate audio.",true)}}
  override fun onSetFailure(e:String){onCreateFailure(e)}
 }
 fun sendLocal(){
  val peer=pc?:return;if(localSent||inFlight||local==null)return;val d=peer.localDescription?:return;val type=if(caller)"offer"else "answer"
  val s=try{ControllerApi.obj("type",type,"sdp",d.description)}catch(_:JSONException){finish("disconnect","Audio description unavailable.",true);return}
  if(!HumanCallPolicy.description(s,type)){finish("disconnect","Invalid audio-only session.",true);return};localSent=true;action(type,s,Done{v->`object`(v)?.let{sync(it)}},Fail{localSent=false})
 }
 fun audioStats(){
  val peer=pc?:return;if(statsPending)return;val g=generation;statsPending=true
  try{peer.getStats{r->main.post{if(!same(g)||pc==null)return@post;statsPending=false;var inbound=false;var outbound=false
   for(stat in r.statsMap.values){val m=stat.members;if(m["kind"].toString()!="audio"&&m["mediaType"].toString()!="audio")continue;try{if(stat.type=="inbound-rtp")inbound=inbound||m["bytesReceived"].toString().toDouble()>0 else if(stat.type=="outbound-rtp")outbound=outbound||m["bytesSent"].toString().toDouble()>0}catch(_:Exception){}}
   remoteMediaSeen=remoteMediaSeen||inbound;localMediaSeen=localMediaSeen||outbound
   status?.text=if(remoteMediaSeen&&localMediaSeen)"Peer connected · audio packets both ways (audibility unverified)"else if(connectedAt>0&&SystemClock.elapsedRealtime()-connectedAt>7000)"Audio packets missing · microphone/network check"else "Peer connected · checking audio packets"
  }}}catch(_:Exception){statsPending=false}
 }
 @JvmField val tick:Runnable=object:Runnable{override fun run(){
  if(a.isDestroyed||!a.isForeground())return
  if(a.data()==null||!a.api.connected()){if(active())localFinish(false);a.handleCallRevocation();main.postDelayed(this,1000);return};resetIdentity()
  if(active()&&dialog!=null){val n=SystemClock.elapsedRealtime();val secs=if(connectedAt>0)maxOf(0L,(n-connectedAt)/1000)else maxOf(0L,(deadline-n+999)/1000);clock?.text=String.format(Locale.US,"%02d:%02d",secs/60,secs%60)}
  if(audioRoute.running)audioRoute.refresh();if(pc!=null&&connectedAt==0L&&SystemClock.elapsedRealtime()>connectDeadline)finish("disconnect","Could not connect across these networks.",true)
  if(disconnectedAt>0&&SystemClock.elapsedRealtime()-disconnectedAt>5000)finish("disconnect","Connection lost.",true)
  if(available()&&!a.isBusy()&&!inFlight&&!waitingPermission&&state !in setOf("ready","starting","closed")){
   if(pc!=null&&local!=null&&!localSent&&localReadyAt>0&&(pc?.iceGatheringState()==PeerConnection.IceGatheringState.COMPLETE||SystemClock.elapsedRealtime()>=localReadyAt))sendLocal()
   if(connectedAt>0&&remoteMediaSeen&&localMediaSeen&&!connectedSent&&!inFlight){connectedSent=true;action("connected",null,Done{},Fail{connectedSent=false})}
   if(connectedAt>0)audioStats();if(!inFlight)poll()
  };main.postDelayed(this,if(active())1000 else 2000)
 }}
 fun finish(action:String?,message:String,showEnd:Boolean){
  val ci=id;val d=device;val account=owner;val allowed=ci!=null&&a.data()!=null&&identity()==account
  localFinish(showEnd);a.inbox.callEnded();if(showEnd&&dialog!=null){status?.text=message;end?.apply{text="Close";setOnClickListener{localFinish(false)}}}
  if(allowed&&ci!=null&&action!=null)try{a.callIo{try{if(a.api.connected()&&account==identity())a.api.callAction(ci,d,action,null)}catch(_:Exception){}}}catch(_:Exception){}
 }
 fun localFinish(retainDialog:Boolean){
  generation++;inFlight=false;waitingPermission=false;permissionAccepted=false;silence()
  try{track?.setEnabled(false)}catch(_:Exception){};try{pc?.let{it.close();it.dispose()}}catch(_:Exception){};pc=null;try{track?.dispose()}catch(_:Exception){};track=null;try{source?.dispose()}catch(_:Exception){};source=null;audioRoute.stop()
  id=null;thread=null;row=null;local=null;localSent=false;remoteSet=false;connectedSent=false;muted=false;statsPending=false;connectedAt=0;disconnectedAt=0;connectDeadline=0;deadline=0;localReadyAt=0;remoteMediaSeen=false;localMediaSeen=false;failures=0;state=if(retainDialog)"closed"else "idle"
  if(retainDialog&&dialog!=null){positive?.visibility=View.GONE;mute?.visibility=View.GONE;routeControls?.visibility=View.GONE;routeStatus?.visibility=View.GONE}else if(dialog!=null){dialog?.dismiss();dialog=null}
 }
 private fun col()=LinearLayout(a).apply{orientation=LinearLayout.VERTICAL}
 private fun rowLayout()=LinearLayout(a).apply{orientation=LinearLayout.HORIZONTAL}
 private fun bg(color:Int,radius:Int)=GradientDrawable().apply{setColor(color);cornerRadius=dp(a,radius).toFloat()}
 private fun textLabel(box:LinearLayout,value:String?,size:Int,color:Int,bold:Boolean):TextView=TextView(a).apply{text=value;textSize=size.toFloat();setTextColor(color);if(bold)setTypeface(Typeface.DEFAULT,Typeface.BOLD);section(box,this)}
 private fun section(box:LinearLayout,v:View){val lp=LinearLayout.LayoutParams(-1,-2);lp.bottomMargin=dp(a,6);box.addView(v,lp)}
 private fun weighted(box:LinearLayout,v:View){val lp=LinearLayout.LayoutParams(0,-2,1f);lp.setMargins(dp(a,2),0,dp(a,2),0);box.addView(v,lp)}
}
