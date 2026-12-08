# Mantener el puente JavaScript del WebView si se usa en el futuro
-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
