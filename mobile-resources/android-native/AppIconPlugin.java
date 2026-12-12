package lk.tasco.app;

import android.content.ComponentName;
import android.content.pm.PackageManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "AppIcon")
public class AppIconPlugin extends Plugin {
    private static final String ALIAS_AUTO = "lk.tasco.app.MainActivityAuto";
    private static final String ALIAS_BLACK = "lk.tasco.app.MainActivityBlack";
    private static final String ALIAS_WHITE = "lk.tasco.app.MainActivityWhite";

    @PluginMethod
    public void setIcon(PluginCall call) {
        String mode = call.getString("mode", "auto");
        String targetAlias = ALIAS_AUTO;
        if ("dark".equals(mode) || "black".equals(mode)) {
            targetAlias = ALIAS_BLACK;
        } else if ("light".equals(mode) || "white".equals(mode)) {
            targetAlias = ALIAS_WHITE;
        }

        PackageManager pm = getContext().getPackageManager();
        String pkg = getContext().getPackageName();
        String[] aliases = new String[] { ALIAS_AUTO, ALIAS_BLACK, ALIAS_WHITE };

        try {
            ComponentName targetComponent = new ComponentName(pkg, targetAlias);
            if (pm.getComponentEnabledSetting(targetComponent) != PackageManager.COMPONENT_ENABLED_STATE_ENABLED) {
                pm.setComponentEnabledSetting(
                    targetComponent,
                    PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                    PackageManager.DONT_KILL_APP
                );
            }

            for (String alias : aliases) {
                if (!alias.equals(targetAlias)) {
                    ComponentName other = new ComponentName(pkg, alias);
                    if (pm.getComponentEnabledSetting(other) != PackageManager.COMPONENT_ENABLED_STATE_DISABLED) {
                        pm.setComponentEnabledSetting(
                            other,
                            PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                            PackageManager.DONT_KILL_APP
                        );
                    }
                }
            }

            JSObject ret = new JSObject();
            ret.put("mode", mode);
            ret.put("alias", targetAlias);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to switch Android home icon: " + e.getMessage());
        }
    }
}
