package com.remindme.desktop

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject

class ReminderWidgetProvider : AppWidgetProvider() {
  companion object {
    fun update(context: Context, data: JSONObject?) {
      val manager = AppWidgetManager.getInstance(context) ?: return
      val component = ComponentName(context, ReminderWidgetProvider::class.java)
      val ids = manager.getAppWidgetIds(component)
      if (ids.isEmpty()) {
        return
      }
      val views = buildViews(context, data)
      manager.updateAppWidget(ids, views)
    }

    private fun buildViews(context: Context, data: JSONObject?): RemoteViews {
      val views = RemoteViews(context.packageName, R.layout.widget_reminder)
      if (data == null) {
        views.setTextViewText(R.id.widget_title, "RemindMe")
        views.setTextViewText(
          R.id.widget_body,
          context.getString(R.string.widget_open_app)
        )
        views.setViewVisibility(R.id.widget_chronometer, View.GONE)
        views.setViewVisibility(R.id.widget_time, View.GONE)
        views.setViewVisibility(R.id.widget_primary, View.GONE)
        views.setViewVisibility(R.id.widget_pause, View.GONE)
        views.setOnClickPendingIntent(R.id.widget_root, openIntent(context))
        return views
      }

      val en = data.optString("language", "ru") == "en"
      val title = data.optString("title", "RemindMe")
      val body = data.optString("body", "")
      val remaining = data.optLong("remainingSeconds", 0)
      val paused = data.optBoolean("paused", false)
      val active = data.optBoolean("active", false)
      val phase = data.optString("phase", "off")

      views.setTextViewText(R.id.widget_title, "RemindMe · $title")
      views.setTextViewText(R.id.widget_body, body)
      views.setOnClickPendingIntent(R.id.widget_root, openIntent(context))

      if (active && !paused && remaining > 0 && phase != "done") {
        views.setViewVisibility(R.id.widget_chronometer, View.VISIBLE)
        views.setViewVisibility(R.id.widget_time, View.GONE)
        views.setChronometer(
          R.id.widget_chronometer,
          SystemClock.elapsedRealtime() + remaining * 1000,
          null,
          true
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
          views.setChronometerCountDown(R.id.widget_chronometer, true)
        }
      } else {
        views.setViewVisibility(R.id.widget_chronometer, View.GONE)
        views.setViewVisibility(R.id.widget_time, View.VISIBLE)
        views.setTextViewText(
          R.id.widget_time,
          when {
            paused -> if (en) "Paused" else "Пауза"
            phase == "done" -> if (en) "Done" else "Готово"
            else -> if (en) "Off" else "Выкл."
          }
        )
      }

      if (active) {
        val showPrimary = phase == "activity" || phase == "done" || phase == "off"
        views.setViewVisibility(
          R.id.widget_primary,
          if (showPrimary) View.VISIBLE else View.GONE
        )
        views.setTextViewText(
          R.id.widget_primary,
          data.optString("primaryLabel", if (en) "Done" else "Готово")
        )
        val kind = data.optString("kind", "water")
        views.setOnClickPendingIntent(
          R.id.widget_primary,
          if (data.optString("primaryAction", "complete") == "open") {
            openIntent(context)
          } else {
            actionIntent(context, data.optString("primaryAction", "complete"), kind, null)
          }
        )
        views.setViewVisibility(R.id.widget_pause, View.VISIBLE)
        views.setTextViewText(
          R.id.widget_pause,
          if (paused) (if (en) "Resume" else "Продолжить")
          else (if (en) "Pause" else "Пауза")
        )
        views.setOnClickPendingIntent(
          R.id.widget_pause,
          actionIntent(context, "toggle-pause", kind, null)
        )
      } else {
        views.setViewVisibility(R.id.widget_primary, View.GONE)
        views.setViewVisibility(R.id.widget_pause, View.GONE)
      }

      return views
    }

    private fun openIntent(context: Context): PendingIntent {
      val intent = Intent(context, MainActivity::class.java)
        .putExtra("remindme_action", "open")
        .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      return PendingIntent.getActivity(
        context,
        40,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
    }

    private fun actionIntent(
      context: Context,
      action: String,
      kind: String?,
      minutes: Int?
    ): PendingIntent {
      val intent = Intent(context, ReminderActionReceiver::class.java)
        .setAction(ReminderActionReceiver.ACTION)
        .putExtra("action", action)
        .putExtra("kind", kind)
        .putExtra("minutes", minutes ?: 5)
      val request = 100 + action.hashCode() * 31 + (kind?.hashCode() ?: 0)
      return PendingIntent.getBroadcast(
        context,
        request,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
    }
  }

  override fun onUpdate(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetIds: IntArray
  ) {
    val data = ReminderService.storedPayload(context)
    appWidgetManager.updateAppWidget(appWidgetIds, buildViews(context, data))
  }
}
