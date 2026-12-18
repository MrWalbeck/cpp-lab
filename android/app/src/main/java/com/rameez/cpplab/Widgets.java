package com.rameez.cpplab;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;
import android.view.View;

public final class Widgets {
    static final String PREF="cpp_lab_widgets";
    private Widgets() {}
    public static final class Tip extends AppWidgetProvider {
        @Override public void onUpdate(Context c,AppWidgetManager m,int[] ids){render(c,m,ids,"tip");}
    }
    public static final class Progress extends AppWidgetProvider {
        @Override public void onUpdate(Context c,AppWidgetManager m,int[] ids){render(c,m,ids,"progress");}
    }
    static void refresh(Context c){
        AppWidgetManager m=AppWidgetManager.getInstance(c);
        render(c,m,m.getAppWidgetIds(new ComponentName(c,Tip.class)),"tip");
        render(c,m,m.getAppWidgetIds(new ComponentName(c,Progress.class)),"progress");
    }
    private static void render(Context c,AppWidgetManager m,int[] ids,String mode){
        SharedPreferences data=c.getSharedPreferences(PREF,Context.MODE_PRIVATE);
        String title,text,screen;
        if(mode.equals("tip")){title="Cpp Lab · Daily tip";text=data.getString("tip","Try one C++ example to see how it works.");screen="practice";}
        else{title="Cpp Lab · Progress";text=data.getInt("percent",0)+"% complete\n"+data.getInt("runs",0)+" programs run";screen="progress";}
        for(int id:ids){
            RemoteViews view=new RemoteViews(c.getPackageName(),R.layout.cpp_lab_widget);view.setTextViewText(R.id.lab_widget_title,title);view.setTextViewText(R.id.lab_widget_body,text);view.setViewVisibility(R.id.lab_widget_action,mode.equals("tip")?View.VISIBLE:View.GONE);
            Intent launch=new Intent(Intent.ACTION_VIEW,Uri.parse("cpp-lab://widget/"+screen),c,MainActivity.class);launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP);
            view.setOnClickPendingIntent(R.id.lab_widget_root,PendingIntent.getActivity(c,id,launch,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE));m.updateAppWidget(id,view);
        }
    }
}
