package com.remindme.desktop

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class ReminderAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val payload = intent.getStringExtra(ReminderService.EXTRA_PAYLOAD) ?: return
    ReminderService.alert(context, payload)
  }
}
