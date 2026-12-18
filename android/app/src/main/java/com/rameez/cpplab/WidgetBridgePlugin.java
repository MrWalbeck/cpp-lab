package com.rameez.cpplab;
import android.content.Context;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
@CapacitorPlugin(name="WidgetBridge")
public class WidgetBridgePlugin extends Plugin {
 @PluginMethod public void updateWidgets(PluginCall call){
  String tip=call.getString("tip", "Practice a little C++ today.");
  getContext().getSharedPreferences(Widgets.PREF,Context.MODE_PRIVATE).edit()
    .putInt("percent",Math.max(0,Math.min(100,call.getInt("percent",0))))
    .putInt("runs",Math.max(0,call.getInt("runs",0)))
    .putString("tip",tip.substring(0,Math.min(tip.length(),180))).apply();
  Widgets.refresh(getContext());call.resolve();
 }
}
