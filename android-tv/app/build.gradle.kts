plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Puedes sobreescribir la URL al compilar: ./gradlew assembleRelease -PAPP_URL=https://tu-dominio.com
val configuredAppUrl: String =
    (project.findProperty("APP_URL") as? String)?.trim()?.takeIf { it.isNotEmpty() }
        ?: "https://tu-dominio-lotto.com"

android {
    namespace = "com.lottoactivo.tv"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.lottoactivo.tv"
        minSdk = 23
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        buildConfigField("String", "DEFAULT_APP_URL", "\"$configuredAppUrl\"")
    }

    buildFeatures {
        buildConfig = true
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.12.1")
}
