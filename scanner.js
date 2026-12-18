/*
 * SCANNER.JS — lecture des codes-barres via caméra
 * ------------------------------------------------
 * Ce module est chargé uniquement sur les pages qui possèdent un scanner.
 *
 * Pourquoi ZXing ?
 * BarcodeDetector n'est pas disponible dans toutes les versions de Safari.
 * ZXing fournit un moteur de lecture indépendant de cette API native.
 *
 * Conditions nécessaires :
 * - le site doit être servi en HTTPS ;
 * - l'utilisateur doit autoriser l'accès à la caméra ;
 * - la bibliothèque ZXing doit avoir été chargée avant ce fichier.

/*
 * SCANNER.JS — lecteur de codes-barres
 * Retour à decodeFromVideoDevice(), utilisé dans l'ancienne version.
 */
(() => {
  "use strict";

  let controls = null;
  let scanning = false;
  let starting = false;

  const $ = id => document.getElementById(id);

  function stopScanner(hide = true) {
    scanning = false;
    starting = false;

    if (controls) {
      try { controls.stop(); } catch (e) {
        console.warn("Arrêt ZXing :", e);
      }
      controls = null;
    }

    const video = $("video");
    if (video) {
      const stream = video.srcObject;
      if (stream?.getTracks) {
        stream.getTracks().forEach(track => track.stop());
      }
      video.pause();
      video.srcObject = null;
    }

    if (hide) $("scannerCard")?.classList.add("hidden");
  }

  async function startScanner(onRead) {
    const panel = $("scannerCard");
    const video = $("video");
    const status = $("scanStatus");

    if (!panel || !video || !status || starting || scanning) return;

    stopScanner(false);
    panel.classList.remove("hidden");
    status.textContent = "Préparation de la caméra…";

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      status.textContent = "La caméra nécessite une connexion HTTPS.";
      return;
    }

    if (!window.ZXingBrowser?.BrowserMultiFormatReader) {
      status.textContent = "Le lecteur de codes-barres n'a pas été chargé. Recharge la page.";
      return;
    }

    starting = true;

    try {
      const reader = new ZXingBrowser.BrowserMultiFormatReader();
      scanning = true;
      status.textContent = "Ouverture de la caméra…";

      // Méthode utilisée dans l'ancienne version fonctionnelle.
      const newControls = await reader.decodeFromVideoDevice(
        undefined,
        video,
        (result, error) => {
          if (!scanning || !result) return;

          const code = result.getText();
          scanning = false;
          status.textContent = "Code lu : " + code;

          stopScanner(false);

          try {
            onRead(code);
          } catch (e) {
            console.error("Erreur de traitement du code :", e);
          }
        }
      );

      starting = false;

      if (scanning) {
        controls = newControls;
        status.textContent =
          "Caméra activée. Place le code-barres dans l'image.";
      } else {
        newControls?.stop?.();
      }

    } catch (error) {
      scanning = false;
      starting = false;
      stopScanner(false);

      console.error("Erreur scanner :", error);

      if (error.name === "NotAllowedError") {
        status.textContent = "Accès caméra refusé. Autorise la caméra dans les réglages du navigateur.";
      } else if (error.name === "NotFoundError") {
        status.textContent = "Aucune caméra compatible trouvée.";
      } else {
        status.textContent = "Impossible d'ouvrir la caméra : " +
          (error.message || "erreur inconnue");
      }
    }
  }

  function attach(buttonId, onRead) {
    const button = $(buttonId);
    if (!button) return;

    button.addEventListener("click", () => startScanner(onRead));

    const close = $("closeScanner");
    if (close && !close.dataset.scannerBound) {
      close.dataset.scannerBound = "true";
      close.addEventListener("click", () => stopScanner(true));
    }
  }

  window.PinceauScanner = {
    attach,
    stop: stopScanner
  };
})();
