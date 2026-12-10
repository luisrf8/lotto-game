package com.lottoactivo.tv

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

class MainActivity : AppCompatActivity() {

    companion object {
        const val PREFS_NAME = "lotto_tv_prefs"
        const val KEY_APP_URL = "app_url"
        const val KEY_AUTO_START = "auto_start_on_boot"
        private const val DESKTOP_VIEWPORT_WIDTH = 1920
        private const val DESKTOP_USER_AGENT =
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
        private const val RETRY_INTERVAL_MS = 10_000L
        private const val DAILY_ROLLOVER_CHECK_MS = 300_000L
        private const val BACK_EXIT_WINDOW_MS = 2_500L
    }

    private lateinit var webView: WebView
    private lateinit var errorOverlay: View
    private lateinit var errorSubtitle: TextView
    private lateinit var retryButton: Button
    private lateinit var configButton: Button

    private val mainHandler = Handler(Looper.getMainLooper())
    private var retryRunnable: Runnable? = null
    private var dailyRolloverRunnable: Runnable? = null
    private var lastLoadedDayKey: String = currentDayKey()
    private var lastBackPressAt = 0L
    private var hasMainFrameError = false
    private var networkCallback: ConnectivityManager.NetworkCallback? = null

    private fun currentDayKey(): String {
        val cal = java.util.Calendar.getInstance()
        return String.format(
            java.util.Locale.US,
            "%04d-%02d-%02d",
            cal.get(java.util.Calendar.YEAR),
            cal.get(java.util.Calendar.MONTH) + 1,
            cal.get(java.util.Calendar.DAY_OF_MONTH)
        )
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Mantener la pantalla del televisor siempre encendida (sin protector de pantalla ni suspension)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setContentView(R.layout.activity_main)
        enableImmersiveFullscreen()

        webView = findViewById(R.id.tvWebView)
        errorOverlay = findViewById(R.id.errorOverlay)
        errorSubtitle = findViewById(R.id.errorSubtitle)
        retryButton = findViewById(R.id.btnRetry)
        configButton = findViewById(R.id.btnConfigureUrl)

        retryButton.setOnClickListener { loadConfiguredUrl() }
        configButton.setOnClickListener { showKioskSettingsDialog() }

        configureWebView()
        registerNetworkRecovery()
        loadConfiguredUrl(clearCache = true)
        startDailyRolloverWatcher()
    }

    override fun onResume() {
        super.onResume()
        enableImmersiveFullscreen()
        webView.onResume()
        webView.requestFocus()
        val today = currentDayKey()
        if (today != lastLoadedDayKey) {
            loadConfiguredUrl(clearCache = true)
        }
    }

    override fun onPause() {
        webView.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        cancelAutoRetry()
        stopDailyRolloverWatcher()
        unregisterNetworkRecovery()
        webView.destroy()
        super.onDestroy()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            enableImmersiveFullscreen()
        }
    }

    private fun enableImmersiveFullscreen() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.hide(WindowInsetsCompat.Type.systemBars())
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null)
        webView.isFocusable = true
        webView.isFocusableInTouchMode = true

        val metrics = resources.displayMetrics
        val physicalWidth = maxOf(metrics.widthPixels, metrics.heightPixels).coerceAtLeast(1280)
        val initialScalePercent = ((physicalWidth * 100f) / DESKTOP_VIEWPORT_WIDTH).toInt().coerceIn(25, 400)
        webView.setInitialScale(initialScalePercent)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            loadWithOverviewMode = true
            useWideViewPort = true
            textZoom = 100
            userAgentString = DESKTOP_USER_AGENT
            builtInZoomControls = false
            displayZoomControls = false
            cacheMode = WebSettings.LOAD_NO_CACHE
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                safeBrowsingEnabled = false
            }
        }

        webView.webChromeClient = WebChromeClient()
        webView.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                hasMainFrameError = false
                cancelAutoRetry()
                super.onPageStarted(view, url, favicon)
            }

            override fun onPageCommitVisible(view: WebView?, url: String?) {
                super.onPageCommitVisible(view, url)
                applyDesktopViewport(view)
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                applyDesktopViewport(view)
                if (!hasMainFrameError) {
                    errorOverlay.visibility = View.GONE
                    webView.visibility = View.VISIBLE
                    webView.requestFocus()
                }
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (request?.isForMainFrame == true) {
                    val desc = error?.description?.toString() ?: "Error de red"
                    showErrorState("Sin conexión con el servidor ($desc). Reintentando cada 10 s...")
                }
            }

            override fun onReceivedHttpError(
                view: WebView?,
                request: WebResourceRequest?,
                errorResponse: WebResourceResponse?
            ) {
                super.onReceivedHttpError(view, request, errorResponse)
                if (request?.isForMainFrame == true && (errorResponse?.statusCode ?: 200) >= 500) {
                    showErrorState(
                        "El servidor respondió error ${errorResponse?.statusCode}. Reintentando cada 10 s..."
                    )
                }
            }
        }
    }

    private fun applyDesktopViewport(view: WebView?) {
        val targetView = view ?: return
        val metrics = resources.displayMetrics
        val density = metrics.density.takeIf { it > 0f } ?: 1f
        val dpWidth = maxOf(metrics.widthPixels, metrics.heightPixels) / density
        val cssScale = (dpWidth / DESKTOP_VIEWPORT_WIDTH.toFloat()).coerceIn(0.25f, 4.0f)
        val scaleStr = String.format(java.util.Locale.US, "%.4f", cssScale)

        val js = """
            (function() {
              var content = 'width=$DESKTOP_VIEWPORT_WIDTH, initial-scale=$scaleStr, minimum-scale=$scaleStr, maximum-scale=$scaleStr, user-scalable=no';
              var meta = document.querySelector('meta[name="viewport"]');
              if (!meta) {
                meta = document.createElement('meta');
                meta.name = 'viewport';
                document.head && document.head.appendChild(meta);
              }
              if (meta && meta.getAttribute('content') !== content) {
                meta.setAttribute('content', content);
              }
            })();
        """.trimIndent()
        targetView.evaluateJavascript(js, null)
    }

    private fun getSavedAppUrl(): String {
        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val saved = prefs.getString(KEY_APP_URL, null)?.trim()
        return if (!saved.isNullOrEmpty()) saved else BuildConfig.DEFAULT_APP_URL
    }

    private fun loadConfiguredUrl(clearCache: Boolean = false) {
        cancelAutoRetry()
        hasMainFrameError = false
        lastLoadedDayKey = currentDayKey()
        if (clearCache) {
            webView.clearCache(true)
        }
        errorOverlay.visibility = View.GONE
        webView.visibility = View.VISIBLE
        webView.loadUrl(getSavedAppUrl())
    }

    private fun startDailyRolloverWatcher() {
        stopDailyRolloverWatcher()
        val runnable = object : Runnable {
            override fun run() {
                if (!isFinishing && !isDestroyed) {
                    val today = currentDayKey()
                    if (today != lastLoadedDayKey) {
                        loadConfiguredUrl(clearCache = true)
                    }
                    mainHandler.postDelayed(this, DAILY_ROLLOVER_CHECK_MS)
                }
            }
        }
        dailyRolloverRunnable = runnable
        mainHandler.postDelayed(runnable, DAILY_ROLLOVER_CHECK_MS)
    }

    private fun stopDailyRolloverWatcher() {
        dailyRolloverRunnable?.let { mainHandler.removeCallbacks(it) }
        dailyRolloverRunnable = null
    }

    private fun showErrorState(message: String) {
        hasMainFrameError = true
        errorSubtitle.text = "$message\nURL actual: ${getSavedAppUrl()}"
        errorOverlay.visibility = View.VISIBLE
        retryButton.requestFocus()
        scheduleAutoRetry()
    }

    private fun scheduleAutoRetry() {
        cancelAutoRetry()
        val runnable = Runnable {
            if (!isFinishing && !isDestroyed) {
                loadConfiguredUrl()
            }
        }
        retryRunnable = runnable
        mainHandler.postDelayed(runnable, RETRY_INTERVAL_MS)
    }

    private fun cancelAutoRetry() {
        retryRunnable?.let { mainHandler.removeCallbacks(it) }
        retryRunnable = null
    }

    private fun registerNetworkRecovery() {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return
        val request = NetworkRequest.Builder()
            .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            .build()

        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                mainHandler.post {
                    if (hasMainFrameError) {
                        loadConfiguredUrl()
                    }
                }
            }
        }
        networkCallback = callback
        try {
            cm.registerNetworkCallback(request, callback)
        } catch (_: Exception) {
        }
    }

    private fun unregisterNetworkRecovery() {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return
        networkCallback?.let {
            try {
                cm.unregisterNetworkCallback(it)
            } catch (_: Exception) {
            }
        }
        networkCallback = null
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.action == KeyEvent.ACTION_DOWN) {
            when (event.keyCode) {
                // Boton Menu / Info / Settings / F2 del control remoto abre ajustes de URL del kiosco
                KeyEvent.KEYCODE_MENU,
                KeyEvent.KEYCODE_SETTINGS,
                KeyEvent.KEYCODE_INFO,
                KeyEvent.KEYCODE_F2 -> {
                    showKioskSettingsDialog()
                    return true
                }

                // Manejo inteligente de boton Atras para evitar salir del modo kiosco por error
                KeyEvent.KEYCODE_BACK -> {
                    if (errorOverlay.visibility == View.VISIBLE) {
                        handleDoubleBackToExit()
                        return true
                    }
                    webView.evaluateJavascript(
                        "(function(){ return window.__LOTTO_TV_HANDLE_BACK__ ? window.__LOTTO_TV_HANDLE_BACK__() : false; })()"
                    ) { result ->
                        if (result != "true") {
                            handleDoubleBackToExit()
                        }
                    }
                    return true
                }
            }
        }
        return super.dispatchKeyEvent(event)
    }

    private fun handleDoubleBackToExit() {
        val now = System.currentTimeMillis()
        if (now - lastBackPressAt <= BACK_EXIT_WINDOW_MS) {
            finish()
        } else {
            lastBackPressAt = now
            Toast.makeText(
                this,
                "Presiona Atrás de nuevo para salir (o Menú para configurar URL)",
                Toast.LENGTH_SHORT
            ).show()
        }
    }

    private fun showKioskSettingsDialog() {
        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val pad = (20 * resources.displayMetrics.density).toInt()
            setPadding(pad, pad, pad, pad)
        }

        val urlInput = EditText(this).apply {
            setText(getSavedAppUrl())
            hint = "https://tu-servidor-lotto.com"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            setSingleLine(true)
        }

        val autoStartCheck = CheckBox(this).apply {
            text = "Iniciar automáticamente al encender el televisor"
            isChecked = prefs.getBoolean(KEY_AUTO_START, true)
        }

        container.addView(urlInput)
        container.addView(autoStartCheck)

        AlertDialog.Builder(this)
            .setTitle("Configuración Lotto Activo TV")
            .setMessage("Ingresa la URL HTTPS del servidor web:")
            .setView(container)
            .setPositiveButton("Guardar y recargar") { _, _ ->
                var nextUrl = urlInput.text.toString().trim()
                if (nextUrl.isNotEmpty() && !nextUrl.startsWith("http://") && !nextUrl.startsWith("https://")) {
                    nextUrl = "https://$nextUrl"
                }
                prefs.edit()
                    .putString(KEY_APP_URL, nextUrl.ifEmpty { BuildConfig.DEFAULT_APP_URL })
                    .putBoolean(KEY_AUTO_START, autoStartCheck.isChecked)
                    .apply()
                loadConfiguredUrl(clearCache = true)
            }
            .setNeutralButton("Recargar ahora") { _, _ ->
                loadConfiguredUrl(clearCache = true)
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }
}
