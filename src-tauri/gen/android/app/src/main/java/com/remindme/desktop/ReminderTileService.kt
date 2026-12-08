package com.remindme.desktop

import android.content.ComponentName
import android.content.Context
import android.graphics.drawable.Icon
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

class ReminderTileService : TileService() {
  companion object {
    fun refresh(context: Context) {
      try {
        TileService.requestListeningState(
          context,
          ComponentName(context, ReminderTileService::class.java)
        )
      } catch (_: Exception) {
        // The tile may not be added to the shade yet.
      }
    }
  }

  override fun onStartListening() {
    super.onStartListening()
    val tile = qsTile ?: return
    val data = ReminderService.storedPayload(this)
    val active = data?.optBoolean("active", false) == true
    val paused = data?.optBoolean("paused", false) == true
    val en = data?.optString("language", "ru") == "en"
    tile.label = "RemindMe"
    tile.state = if (active && !paused) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
    tile.icon = Icon.createWithResource(this, R.drawable.ic_stat_timer)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      tile.subtitle = when {
        !active -> if (en) "Off" else "Выкл."
        paused -> if (en) "Paused" else "Пауза"
        else -> data?.optString("title", if (en) "Active" else "Активно") ?: ""
      }
    }
    tile.updateTile()
  }

  override fun onClick() {
    super.onClick()
    ReminderService.togglePause(this)
    val tile = qsTile ?: return
    val paused = ReminderService.storedPayload(this)?.optBoolean("paused", false) == true
    tile.state = if (paused) Tile.STATE_INACTIVE else Tile.STATE_ACTIVE
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      val en = ReminderService.storedPayload(this)?.optString("language", "ru") == "en"
      tile.subtitle = if (paused) (if (en) "Paused" else "Пауза")
      else (if (en) "Active" else "Активно")
    }
    tile.updateTile()
    ReminderTileService.refresh(this)
  }
}
