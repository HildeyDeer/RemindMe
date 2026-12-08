package com.remindme.desktop

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.os.Build
import android.os.IBinder
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.util.Locale

class ReminderService : Service() {
  companion object {
    const val CHANNEL_ACTIVE = "remindme_active"
    const val CHANNEL_ALERT = "remindme_alerts"
    const val ACTIVE_ID = 1001
    const val ALERT_ID = 1002
    const val EXTRA_PAYLOAD = "remindme_payload"
    const val EXTRA_ALERT = "remindme_alert"
    const val EXTRA_ACTION = "remindme_action"
    const val EXTRA_KIND = "remindme_kind"
    const val EXTRA_MINUTES = "remindme_minutes"
    private const val PREFS = "remindme_native"
    private const val KEY_PAYLOAD = "payload"

    @Volatile
    private var running = false

    fun update(context: Context, raw: String) {
      val intent = Intent(context, ReminderService::class.java)
        .putExtra(EXTRA_PAYLOAD, raw)
      start(context, intent)
    }

    fun alert(context: Context, raw: String) {
      val intent = Intent(context, ReminderService::class.java)
        .putExtra(EXTRA_PAYLOAD, raw)
        .putExtra(EXTRA_ALERT, true)
      start(context, intent)
    }

    fun action(context: Context, action: String, kind: String?, minutes: Int) {
      val intent = Intent(context, ReminderService::class.java)
        .putExtra(EXTRA_ACTION, action)
        .putExtra(EXTRA_KIND, kind)
        .putExtra(EXTRA_MINUTES, minutes)
      start(context, intent)
    }

    private fun start(context: Context, intent: Intent) {
      try {
        if (running) {
          context.startService(intent)
        } else {
          ContextCompat.startForegroundService(context, intent)
        }
      } catch (_: Exception) {
        // Background start restrictions; the next foreground sync retries.
      }
    }

    fun togglePause(context: Context) {
      action(context, "toggle-pause", null, 0)
    }

    fun storedPayload(context: Context): JSONObject? {
      val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        .getString(KEY_PAYLOAD, null) ?: return null
      return try {
        JSONObject(raw)
      } catch (_: Exception) {
        null
      }
    }
  }

  private var payload: JSONObject? = null

  override fun onCreate() {
    super.onCreate()
    running = true
    ensureChannels()
  }

  override fun onDestroy() {
    running = false
    super.onDestroy()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val raw = intent?.getStringExtra(EXTRA_PAYLOAD)
    if (raw != null) {
      payload = try {
        JSONObject(raw)
      } catch (_: Exception) {
        payload
      }
      payload?.let {
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(KEY_PAYLOAD, it.toString()).apply()
      }
    } else if (payload == null) {
      payload = storedPayload(this)
    }

    try {
      ServiceCompat.startForeground(
        this,
        ACTIVE_ID,
        buildNotification(false),
        foregroundType()
      )
    } catch (_: Exception) {
      // Notification permission may be missing; the service still keeps the process alive.
    }

    if (intent?.getBooleanExtra(EXTRA_ALERT, false) == true) {
      notifyAlert()
    }

    val action = intent?.getStringExtra(EXTRA_ACTION)
    if (action != null) {
      handleAction(
        action,
        intent.getStringExtra(EXTRA_KIND),
        intent.getIntExtra(EXTRA_MINUTES, payload?.optInt("snoozeMinutes", 5) ?: 5)
      )
    }

    scheduleAlarm()
    ReminderWidgetProvider.update(this, payload)
    ReminderTileService.refresh(this)
    return START_STICKY
  }

  override fun onBind(intent: Intent?): IBinder? = null

  private fun handleAction(action: String, kind: String?, minutes: Int) {
    val data = payload ?: storedPayload(this) ?: return
    when (action) {
      "complete" -> {
        data.put("phase", "done")
        data.put("title", if (data.optString("language") == "en") "Done" else "Готово")
        data.put("body", if (data.optString("language") == "en") "Nice work" else "Отлично")
        data.put("remainingSeconds", 0)
        data.put("primaryAction", "open")
        data.put("primaryLabel", if (data.optString("language") == "en") "Open" else "Открыть")
        data.put("active", false)
      }
      "snooze" -> {
        val seconds = minutes.coerceAtLeast(1) * 60L
        data.put("phase", "active")
        data.put("paused", false)
        data.put("remainingSeconds", seconds)
        data.put("dueAtMs", System.currentTimeMillis() + seconds * 1000)
      }
      "toggle-pause" -> {
        val paused = !data.optBoolean("paused", false)
        data.put("paused", paused)
        data.put("phase", if (paused) "paused" else "active")
      }
      "open" -> {
        startActivity(
          Intent(this, MainActivity::class.java)
            .putExtra("remindme_action", "open")
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
        return
      }
      else -> return
    }

    payload = data
    getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(KEY_PAYLOAD, data.toString()).apply()
    NotificationManagerCompat.from(this).cancel(ALERT_ID)
    try {
      ServiceCompat.startForeground(
        this,
        ACTIVE_ID,
        buildNotification(false),
        foregroundType()
      )
    } catch (_: Exception) {
      // Best-effort; the action is still forwarded to the app.
    }
    ReminderPlugin.dispatch(this, action, kind ?: data.optString("kind"), minutes)
    scheduleAlarm()
    ReminderWidgetProvider.update(this, data)
    ReminderTileService.refresh(this)
  }

  private fun ensureChannels() {    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      return
    }
    val manager = getSystemService(NotificationManager::class.java)
    val active = NotificationChannel(
      CHANNEL_ACTIVE,
      getString(R.string.channel_active),
      NotificationManager.IMPORTANCE_LOW
    ).apply {
      description = getString(R.string.channel_active_description)
      setShowBadge(false)
    }
    val alerts = NotificationChannel(
      CHANNEL_ALERT,
      getString(R.string.channel_alerts),
      NotificationManager.IMPORTANCE_HIGH
    ).apply {
      description = getString(R.string.channel_alerts_description)
      enableVibration(true)
      setSound(
        android.provider.Settings.System.DEFAULT_NOTIFICATION_URI,
        AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_NOTIFICATION)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build()
      )
    }
    manager.createNotificationChannel(active)
    manager.createNotificationChannel(alerts)
  }

  @SuppressLint("MissingPermission")
  private fun notifyAlert() {
    val data = payload ?: return
    if (!data.optBoolean("active", false) || data.optBoolean("paused", false)) {
      return
    }
    try {
      NotificationManagerCompat.from(this).notify(ALERT_ID, buildNotification(true))
    } catch (_: SecurityException) {
      // Notification permission is not granted.
    }
  }

  private fun buildNotification(alert: Boolean): Notification {
    val data = payload ?: JSONObject()
    val title = data.optString("title", "RemindMe")
    val body = data.optString("body", "")
    val remaining = data.optLong("remainingSeconds", 0)
    val paused = data.optBoolean("paused", false)
    val active = data.optBoolean("active", false)
    val phase = data.optString("phase", "off")
    val language = data.optString("language", "ru")
    val en = language == "en"

    val builder = NotificationCompat.Builder(
      this,
      if (alert) CHANNEL_ALERT else CHANNEL_ACTIVE
    )
      .setSmallIcon(R.drawable.ic_stat_timer)
      .setContentTitle("RemindMe · $title")
      .setContentText(body)
      .setContentIntent(openIntent())
      .setCategory(if (alert) NotificationCompat.CATEGORY_REMINDER else NotificationCompat.CATEGORY_STATUS)
      .setPriority(if (alert) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_LOW)
      .setOngoing(!alert)
      .setAutoCancel(alert)
      .setOnlyAlertOnce(!alert)
      .setShowWhen(false)
      .setCustomContentView(
        buildCompactView(data, title, body, remaining, paused, active, phase)
      )
      .setCustomBigContentView(buildBigView(data, title, body, remaining, paused, active, phase, en))

    if (!alert) {
      builder
        .setSilent(true)
        .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
    } else if (!data.optBoolean("soundEnabled", true)) {
      builder.setSilent(true)
    }

    return builder.build()
  }

  private fun buildCompactView(
    data: JSONObject,
    title: String,
    body: String,
    remaining: Long,
    paused: Boolean,
    active: Boolean,
    phase: String
  ): android.widget.RemoteViews {
    val views = android.widget.RemoteViews(packageName, R.layout.notification_reminder_compact)
    views.setTextViewText(R.id.notification_compact_title, "RemindMe · $title")
    views.setTextViewText(R.id.notification_compact_body, body)

    val showTimer = active && !paused && remaining > 0 && phase != "done"
    if (showTimer) {
      views.setViewVisibility(R.id.notification_compact_chronometer, android.view.View.VISIBLE)
      views.setViewVisibility(R.id.notification_compact_time, android.view.View.GONE)
      views.setChronometer(
        R.id.notification_compact_chronometer,
        SystemClock.elapsedRealtime() + remaining * 1000,
        null,
        true
      )
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        views.setChronometerCountDown(R.id.notification_compact_chronometer, true)
      }
    } else {
      views.setViewVisibility(R.id.notification_compact_chronometer, android.view.View.GONE)
      views.setViewVisibility(R.id.notification_compact_time, android.view.View.VISIBLE)
      views.setTextViewText(
        R.id.notification_compact_time,
        if (paused) (if (data.optString("language", "ru") == "en") "Pause" else "Пауза")
        else formatTime(remaining)
      )
    }
    return views
  }

  private fun buildBigView(
    data: JSONObject,
    title: String,
    body: String,
    remaining: Long,
    paused: Boolean,
    active: Boolean,
    phase: String,
    en: Boolean
  ): android.widget.RemoteViews {
    val views = android.widget.RemoteViews(packageName, R.layout.notification_reminder)
    views.setTextViewText(R.id.notification_title, "RemindMe · $title")
    views.setTextViewText(R.id.notification_body, body)

    val showTimer = active && !paused && remaining > 0 && phase != "done"
    if (showTimer) {
      views.setViewVisibility(R.id.notification_chronometer, android.view.View.VISIBLE)
      views.setViewVisibility(R.id.notification_time, android.view.View.GONE)
      views.setChronometer(
        R.id.notification_chronometer,
        SystemClock.elapsedRealtime() + remaining * 1000,
        null,
        true
      )
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        views.setChronometerCountDown(R.id.notification_chronometer, true)
      }
    } else {
      views.setViewVisibility(R.id.notification_chronometer, android.view.View.GONE)
      views.setViewVisibility(R.id.notification_time, android.view.View.VISIBLE)
      views.setTextViewText(
        R.id.notification_time,
        if (paused) (if (en) "Paused" else "Пауза") else formatTime(remaining)
      )
    }

    val consumed = data.optInt("waterConsumedMl", 0)
    val target = data.optInt("waterTargetMl", 0)
    if (target > 0) {
      views.setViewVisibility(R.id.notification_water, android.view.View.VISIBLE)
      views.setTextViewText(
        R.id.notification_water,
        if (en) "Water ${consumed / 1000.0} / ${target / 1000.0} L"
        else "Вода ${consumed / 1000.0} / ${target / 1000.0} л"
      )
    } else {
      views.setViewVisibility(R.id.notification_water, android.view.View.GONE)
    }

    val primaryAction = data.optString("primaryAction", "open")
    val primaryLabel = data.optString("primaryLabel", if (en) "Open" else "Открыть")
    val kind = data.optString("kind", "water")
    val showPrimary = phase == "activity" || phase == "done" || phase == "off"
    views.setViewVisibility(
      R.id.notification_primary,
      if (showPrimary) android.view.View.VISIBLE else android.view.View.GONE
    )
    views.setTextViewText(R.id.notification_primary, primaryLabel)
    views.setOnClickPendingIntent(
      R.id.notification_primary,
      if (primaryAction == "open") openIntent() else actionIntent(primaryAction, kind, null)
    )

    val snooze = data.optInt("snoozeMinutes", 5)
    if (active && phase != "done") {
      views.setViewVisibility(R.id.notification_snooze, android.view.View.VISIBLE)
      views.setTextViewText(
        R.id.notification_snooze,
        if (en) "+${snooze} min" else "+${snooze} мин"
      )
      views.setOnClickPendingIntent(
        R.id.notification_snooze,
        actionIntent("snooze", kind, snooze)
      )
      views.setViewVisibility(R.id.notification_pause, android.view.View.VISIBLE)
      views.setTextViewText(
        R.id.notification_pause,
        if (paused) (if (en) "Resume" else "Продолжить") else (if (en) "Pause" else "Пауза")
      )
      views.setOnClickPendingIntent(
        R.id.notification_pause,
        actionIntent("toggle-pause", kind, null)
      )
    } else {
      views.setViewVisibility(R.id.notification_snooze, android.view.View.GONE)
      views.setViewVisibility(R.id.notification_pause, android.view.View.GONE)
    }

    return views
  }

  private fun actionIntent(action: String, kind: String?, minutes: Int?): PendingIntent {
    val intent = Intent(this, ReminderActionReceiver::class.java)
      .setAction(ReminderActionReceiver.ACTION)
      .putExtra("action", action)
      .putExtra("kind", kind)
      .putExtra("minutes", minutes ?: 5)
    val request = action.hashCode() * 31 + (kind?.hashCode() ?: 0)
    return PendingIntent.getBroadcast(
      this,
      request,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  private fun openIntent(): PendingIntent {
    val intent = Intent(this, MainActivity::class.java)
      .putExtra("remindme_action", "open")
      .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    return PendingIntent.getActivity(
      this,
      20,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  @SuppressLint("ScheduleExactAlarm")
  private fun scheduleAlarm() {
    val data = payload ?: return
    val dueAt = data.optLong("dueAtMs", 0)
    val active = data.optBoolean("active", false)
    val paused = data.optBoolean("paused", false)
    val manager = getSystemService(AlarmManager::class.java) ?: return
    val intent = Intent(this, ReminderAlarmReceiver::class.java)
      .putExtra(EXTRA_PAYLOAD, data.toString())
    val pending = PendingIntent.getBroadcast(
      this,
      30,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    manager.cancel(pending)
    if (!active || paused || dueAt <= System.currentTimeMillis() + 1000) {
      return
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !manager.canScheduleExactAlarms()) {
      manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, dueAt, pending)
    } else {
      manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, dueAt, pending)
    }
  }

  private fun foregroundType(): Int {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
    } else {
      0
    }
  }

  private fun formatTime(seconds: Long): String {
    val safe = seconds.coerceAtLeast(0)
    val hours = safe / 3600
    val minutes = (safe % 3600) / 60
    val rest = safe % 60
    return if (hours > 0) {
      String.format(Locale.US, "%d:%02d:%02d", hours, minutes, rest)
    } else {
      String.format(Locale.US, "%02d:%02d", minutes, rest)
    }
  }
}
