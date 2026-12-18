package com.rameez.cpplab;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(CppLabUpdaterPlugin.class);
        registerPlugin(WidgetBridgePlugin.class);
        registerPlugin(LocalCodeFilesPlugin.class);
        super.onCreate(savedInstanceState);
    }
    @Override public void onResume() {
        super.onResume();
        LearningUpgradeCleanup.removeOldData(this);
    }
}
