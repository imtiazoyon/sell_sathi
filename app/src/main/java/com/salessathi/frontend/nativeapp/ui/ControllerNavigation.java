package com.salessathi.frontend.nativeapp.ui;

import java.util.ArrayList;
import java.util.List;

/** Pure, typed navigation state. No business, login, or logout operation belongs here. */
public final class ControllerNavigation {
    public enum Route {
        LOGIN, SHOPS, CONNECT, HOME, PRODUCTS, ORDERS, INBOX, CHAT, AGENT,
        SETTINGS, SITE, REPORT, PRODUCT_EDIT, VARIANT, INSTRUCTIONS, NOTIFICATIONS, AUTOMATION, BULK, COUPONS, COUPON_EDIT, FINANCE, COST_EDIT, EXPENSE_EDIT, RESTOCK, STAFF, BACKUP
    }
    private final List<Route> trail=new ArrayList<>();
    public ControllerNavigation(){trail.add(Route.LOGIN);}
    public Route current(){return trail.get(trail.size()-1);}
    public static boolean isRoot(Route r){return r==Route.HOME||r==Route.ORDERS||r==Route.INBOX||r==Route.AGENT||r==Route.SETTINGS;}
    public static boolean isAuth(Route r){return r==Route.LOGIN||r==Route.SHOPS||r==Route.CONNECT;}
    public static boolean isEditor(Route r){return r==Route.PRODUCT_EDIT||r==Route.VARIANT||r==Route.SITE||r==Route.INSTRUCTIONS||r==Route.CHAT||r==Route.AGENT||r==Route.AUTOMATION||r==Route.COUPON_EDIT||r==Route.COST_EDIT||r==Route.EXPENSE_EDIT;}
    public static Route safeRememberedRoot(String raw){
        try{Route r=Route.valueOf(raw);return isRoot(r)?r:Route.HOME;}catch(Exception invalid){return Route.HOME;}
    }
    public Route activeRoot(){for(int i=trail.size()-1;i>=0;i--)if(isRoot(trail.get(i)))return trail.get(i);return null;}
    private void setOnly(Route r){trail.clear();trail.add(r);}
    public Route open(Route wanted,boolean connected){
        if(wanted==null)wanted=Route.LOGIN;
        if(!connected){setOnly(isAuth(wanted)?wanted:Route.LOGIN);return current();}
        if(isAuth(wanted)){setOnly(wanted);return current();}
        if(isRoot(wanted)){
            // Every top-level tab has a single predictable back destination (Home).
            setOnly(Route.HOME);if(wanted!=Route.HOME)trail.add(wanted);return current();
        }
        if(isAuth(current()))setOnly(Route.HOME);
        int existing=trail.indexOf(wanted);
        if(existing>=0){while(trail.size()>existing+1)trail.remove(trail.size()-1);return current();}
        Route parent=requiredParent(wanted);
        if(parent!=null&&current()!=parent){open(parent,true);}
        trail.add(wanted);return current();
    }
    private Route requiredParent(Route r){
        switch(r){
            case PRODUCTS:case NOTIFICATIONS:case AUTOMATION:case FINANCE:case RESTOCK:return Route.HOME;
            case PRODUCT_EDIT:case VARIANT:case BULK:return Route.PRODUCTS;
            case CHAT:return Route.INBOX;
            case STAFF:case BACKUP:case SITE:case INSTRUCTIONS:case COUPONS:return Route.SETTINGS;
            case COUPON_EDIT:return Route.COUPONS;
            case COST_EDIT:case EXPENSE_EDIT:return Route.FINANCE;
            // Reports may originate from either Home or Settings. Preserve that source.
            default:return null;
        }
    }
    /** A null destination means ask to background the app; never log out automatically. */
    public Route previous(boolean connected,boolean hasShops){
        if(!connected){return current()==Route.CONNECT&&hasShops?Route.SHOPS:null;}
        return trail.size()>1?trail.get(trail.size()-2):null;
    }
}
