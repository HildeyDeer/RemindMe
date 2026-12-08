package com.remindme.desktop

import android.app.Activity
import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.webkit.WebView
import androidx.core.app.NotificationManagerCompat
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import org.json.JSONObject

@TauriPlugin
class ReminderPlugin(private val hostActivity: Activity) : Plugin(hostActivity) {
  companion object {
    private const val EVENT_ACTION = "reminder-action"

    @Volatile
    private var instance: ReminderPlugin? = null

    fun dispatch(context: Context, action: String, kind: String? = null, minutes: Int? = null) {
      val current = instance
      if (current != null && current.hasListener(EVENT_ACTION)) {
        try {
          current.trigger(EVENT_ACTION, payload(action, kind, minutes))
          return
        } catch (_: Exception) {
          // Fall through to the pending file below.
        }
      }
      writePending(context, action, kind, minutes)
    }

    private fun payload(action: String, kind: String?, minutes: Int?): JSObject {
      val value = JSObject()
      value.put("action", action)
      if (kind != null) {
        value.put("kind", kind)
      }
      if (minutes != null) {
        value.put("minutes", minutes)
      }
      return value
    }

    private fun writePending(context: Context, action: String, kind: String?, minutes: Int?) {
      try {
        val json = JSONObject()
        json.put("action", action)
        if (kind != null) {
          json.put("kind", kind)
        }
        if (minutes != null) {
          json.put("minutes", minutes)
        }
        context.dataDir.resolve("pending-action.json").writeText(json.toString())
      } catch (_: Exception) {
        // The action is best-effort; the app can still be opened manually.
      }
    }

    fun handleIntent(context: Context, intent: Intent?) {
      val action = intent?.getStringExtra("remindme_action") ?: return
      dispatch(
        context,
        action,
        intent.getStringExtra("remindme_kind"),
        intent.getIntExtra("remindme_minutes", 5)
      )
    }
  }

  override fun load(webView: WebView) {
    instance = this
    handleIntent(hostActivity.applicationContext, hostActivity.intent)
  }

  override fun onNewIntent(intent: Intent) {
    handleIntent(hostActivity.applicationContext, intent)
  }

  @Command
  fun update(invoke: Invoke) {
    val raw = invoke.getRawArgs()
    if (!raw.isNullOrBlank()) {
      ReminderService.update(hostActivity.applicationContext, raw)
    }
    invoke.resolve()
  }

  @Command
  fun openNotificationSettings(invoke: Invoke) {
    val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
      .putExtra(Settings.EXTRA_APP_PACKAGE, hostActivity.packageName)
    startOrDetails(intent)
    invoke.resolve()
  }

  @Command
  fun openBatterySettings(invoke: Invoke) {
    val request = Intent(
      Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
      Uri.parse("package:${hostActivity.packageName}")
    )
    if (!startSafely(request)) {
      startSafely(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
    }
    invoke.resolve()
  }

  @Command
  fun openExactAlarmSettings(invoke: Invoke) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val request = Intent(
        Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
        Uri.parse("package:${hostActivity.packageName}")
      )
      if (!startSafely(request)) {
        startOrDetails(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS))
      }
    } else {
      startOrDetails(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS))
    }
    invoke.resolve()
  }

  @Command
  fun permissionStatus(invoke: Invoke) {
    val power = hostActivity.getSystemService(PowerManager::class.java)
    val ignoring = power?.isIgnoringBatteryOptimizations(hostActivity.packageName) == true
    val exact = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      hostActivity.getSystemService(AlarmManager::class.java)?.canScheduleExactAlarms() == true
    } else {
      true
    }
    val notifications = NotificationManagerCompat.from(hostActivity).areNotificationsEnabled()
    val result = JSObject()
    result.put("notificationsEnabled", notifications)
    result.put("batteryOptimized", !ignoring)
    result.put("exactAlarms", exact)
    invoke.resolve(result)
  }

  private fun startOrDetails(intent: Intent) {
    val details = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
      .setData(Uri.parse("package:${hostActivity.packageName}"))
    if (!startSafely(intent)) {
      startSafely(details)
    }
  }

  private fun startSafely(intent: Intent): Boolean {
    return try {
      if (intent.resolveActivity(hostActivity.packageManager) != null) {
        hostActivity.startActivity(intent)
        true
      } else {
        false
      }
    } catch (_: Exception) {
      false
    }
  }
}
