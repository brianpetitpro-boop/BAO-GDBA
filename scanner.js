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
 */
(() => {
  "use strict";

  let activeControls = null;
  let activeStream = null;
  let isScanning = false;

  const byId = id => document.getElementById(id);

  /** Arrête proprement le lecteur et chaque piste caméra. */
  function stopScanner(hidePanel = true) {
    isScanning = false;

    // ZXing renvoie un objet de contrôle qui arrête sa boucle de lecture.
    if (activeControls) {
      try { activeControls.stop(); } catch (error) {
        console.warn("Arrêt ZXing :", error);
      }
      activeControls = null;
    }

    // On arrête également les pistes directement : cela libère la caméra
    // même si le navigateur ou la bibliothèque conserve encore le flux.
    const video = byId("video");
    const stream = activeStream || video?.srcObject;
    if (stream && typeof stream.getTracks === "function") {
      stream.getTracks().forEach(track => track.stop());
    }
    activeStream = null;

    if (video) {
      video.pause();
      video.srcObject = null;
    }

    if (hidePanel) byId("scannerCard")?.classList.add("hidden");
  }

  /**
   * Démarre la caméra à la suite d'un clic utilisateur.
   * onRead reçoit la chaîne décodée, par exemple un EAN-13.
   */
  async function startScanner(onRead) {
    const panel = byId("scannerCard");
    const video = byId("video");
    const status = byId("scanStatus");

    if (!panel || !video || !status) return;
    stopScanner(false);
    panel.classList.remove("hidden");
    status.textContent = "Préparation de la caméra…";

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      status.textContent = "La caméra nécessite HTTPS. Ouvre le site avec son adresse GitHub Pages.";
      return;
    }
    if (!window.ZXingBrowser?.BrowserMultiFormatReader) {
      status.textContent = "Le lecteur de codes-barres n'a pas été chargé. Vérifie la connexion Internet puis recharge la page.";
      return;
    }

    try {
      // Demande explicitement la caméra arrière lorsqu'elle est disponible.
      const reader = new ZXingBrowser.BrowserMultiFormatReader();
      isScanning = true;
      status.textContent = "Demande d'accès à la caméra…";

      // decodeFromConstraints laisse ZXing gérer le flux vidéo et le cycle
      // de lecture. facingMode=environment demande la caméra arrière à Safari.
      const controlsPromise = reader.decodeFromConstraints(
        {
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          }
        },
        video,
        (result, error) => {
          if (!isScanning || !result) return;
          const decodedText = result.getText();
          isScanning = false;
          status.textContent = "Code lu : " + decodedText;
          // Le contrôle est arrêté juste après sa résolution ci-dessous.
          try { onRead(decodedText); }
          catch (callbackError) { console.error("Traitement du code lu :", callbackError); }
        }
      );

      const controls = await controlsPromise;
      // Le lecteur peut être fermé pendant l'ouverture de la caméra.
      if (isScanning) {
        activeControls = controls;
        const stream = video.srcObject;
        if (stream && typeof stream.getTracks === "function") activeStream = stream;
        status.textContent = "Caméra activée. Place le code-barres dans l'image.";
      } else {
        controls?.stop?.();
        stopScanner(false);
      }

    } catch (error) {
      stopScanner(false);
      const message = error?.name === "NotAllowedError"
        ? "Accès caméra refusé. Autorise la caméra dans les réglages de Safari."
        : error?.name === "NotFoundError"
          ? "Aucune caméra compatible n'a été trouvée."
          : "Impossible d'ouvrir la caméra : " + (error?.message || "erreur inconnue");
      status.textContent = message;
    }
  }

  /** Relie un bouton à la fonction de lecture voulue pour cette page. */
  function attach(buttonId, onRead) {
    const button = byId(buttonId);
    if (!button) return;
    button.addEventListener("click", () => startScanner(onRead));
    byId("closeScanner")?.addEventListener("click", () => stopScanner(true));
  }

  // API volontairement réduite : les autres fichiers ne manipulent pas
  // directement les objets caméra ou les contrôles ZXing.
  window.PinceauScanner = { attach, stop: stopScanner };
})();
