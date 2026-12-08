package com.remindme.desktop

import android.os.Bundle
import android.view.View
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)

    // Android WebView only exposes the display cutout through env(safe-area-*)
    // on many versions, not the status/navigation bars. Read the real insets
    // natively and pass them to the page as CSS variables.
    val root = findViewById<View>(android.R.id.content) ?: webView
    ViewCompat.setOnApplyWindowInsetsListener(root) { _, insets ->
      applySafeArea(webView, insets)
      insets
    }
    ViewCompat.requestApplyInsets(root)

    // The Tauri page can finish booting after the first inset dispatch.
    webView.postDelayed({
      ViewCompat.getRootWindowInsets(webView)?.let { applySafeArea(webView, it) }
    }, 350)
    webView.postDelayed({
      ViewCompat.getRootWindowInsets(webView)?.let { applySafeArea(webView, it) }
    }, 1_200)
  }

  private fun applySafeArea(webView: WebView, insets: WindowInsetsCompat) {
    val bars = insets.getInsets(
      WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
    )
    val density = resources.displayMetrics.density.takeIf { it > 0f } ?: 1f
    val top = (bars.top / density).toInt()
    val bottom = (bars.bottom / density).toInt()
    val left = (bars.left / density).toInt()
    val right = (bars.right / density).toInt()

    val script = """
      (function () {
        var style = document.documentElement.style;
        style.setProperty('--safe-top', '${top}px');
        style.setProperty('--safe-bottom', '${bottom}px');
        style.setProperty('--safe-left', '${left}px');
        style.setProperty('--safe-right', '${right}px');
      })();
    """.trimIndent()

    webView.evaluateJavascript(script, null)
  }
}
