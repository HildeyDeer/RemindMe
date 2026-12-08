package com.remindme.desktop

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class ReminderActionReceiver : BroadcastReceiver() {
  companion object {
    const val ACTION = "com.remindme.desktop.REMINDER_ACTION"
  }

  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != ACTION) {
      return
    }
    val action = intent.getStringExtra("action") ?: return
    ReminderService.action(
      context,
      action,
      intent.getStringExtra("kind"),
      intent.getIntExtra("minutes", 5)
    )
  }
}
