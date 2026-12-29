package com.salessathi.frontend.nativeapp.data;
public final class AudioRoutePolicy{
 public static final int UNKNOWN=0,EARPIECE=1,SPEAKER=2,WIRED=3,BLUETOOTH=4,USB=5,OTHER=6;
 public static boolean proximity(boolean active,boolean foreground,boolean available,boolean confirmed,int route){return active&&foreground&&available&&confirmed&&route==EARPIECE;}
 public static boolean success(int requested,int observed,boolean confirmed){return confirmed&&requested!=UNKNOWN&&requested==observed;}
 public static boolean selectionAllowed(boolean running,boolean supported){return running&&supported;}
 public static String label(int route,boolean confirmed){if(!confirmed)return "Device default · physical route unverified";switch(route){case EARPIECE:return "Handset earpiece";case SPEAKER:return "Loudspeaker";case WIRED:return "Wired headset";case BLUETOOTH:return "Bluetooth audio";case USB:return "USB audio";case OTHER:return "Other device route";default:return "Device default · route unavailable";}}
}
