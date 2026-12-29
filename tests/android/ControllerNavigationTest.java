import com.salessathi.frontend.nativeapp.ui.ControllerNavigation;
import com.salessathi.frontend.nativeapp.ui.ControllerNavigation.Route;

public final class ControllerNavigationTest {
    static void eq(Object want,Object got){if(want!=got)throw new AssertionError("wanted "+want+" got "+got);}
    public static void main(String[] args){
        ControllerNavigation n=new ControllerNavigation();
        eq(Route.LOGIN,n.current());eq(null,n.previous(false,false));
        eq(Route.LOGIN,n.open(Route.PRODUCT_EDIT,false));
        eq(Route.SHOPS,n.open(Route.SHOPS,false));eq(null,n.previous(false,true));
        eq(Route.CONNECT,n.open(Route.CONNECT,false));eq(Route.SHOPS,n.previous(false,true));
        n.open(n.previous(false,true),false);eq(Route.SHOPS,n.current());
        n.open(Route.CONNECT,false);eq(null,n.previous(false,false));
        n.open(Route.HOME,true);eq(null,n.previous(true,true));
        n.open(Route.PRODUCTS,true);eq(Route.HOME,n.previous(true,true));
        n.open(Route.PRODUCT_EDIT,true);eq(Route.PRODUCTS,n.previous(true,true));eq(Route.HOME,n.activeRoot());
        n.open(Route.PRODUCTS,true);eq(Route.HOME,n.previous(true,true));
        n.open(Route.VARIANT,true);eq(Route.PRODUCTS,n.previous(true,true));
        n.open(Route.INBOX,true);eq(Route.HOME,n.previous(true,true));
        n.open(Route.CHAT,true);eq(Route.INBOX,n.previous(true,true));eq(Route.INBOX,n.activeRoot());
        n.open(Route.INBOX,true);n.open(Route.INBOX,true);eq(Route.HOME,n.previous(true,true));
        n.open(Route.SETTINGS,true);n.open(Route.INSTRUCTIONS,true);eq(Route.SETTINGS,n.previous(true,true));
        n.open(Route.SETTINGS,true);n.open(Route.REPORT,true);eq(Route.SETTINGS,n.previous(true,true));
        n.open(Route.HOME,true);n.open(Route.REPORT,true);eq(Route.HOME,n.previous(true,true));eq(Route.HOME,n.activeRoot());
        n.open(Route.REPORT,true);eq(Route.HOME,n.previous(true,true));
        n.open(Route.LOGIN,false);eq(null,n.activeRoot());eq(null,n.previous(false,true));
        eq(Route.HOME,ControllerNavigation.safeRememberedRoot("CHAT"));eq(Route.HOME,ControllerNavigation.safeRememberedRoot("LOGIN"));eq(Route.HOME,ControllerNavigation.safeRememberedRoot(null));eq(Route.SETTINGS,ControllerNavigation.safeRememberedRoot("SETTINGS"));
        System.out.println("PASS typed route stack; caller-origin report back, repeated tab, guarded auth, safe restoration, never implicit logout");
    }
}
