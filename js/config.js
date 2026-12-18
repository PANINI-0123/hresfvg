/* Impostazioni del sito. Per aggiungere un modello basta una nuova voce qui.
   - baseUrl: indirizzo dove il modello pubblica manifest.json e le immagini (stesso formato del WRF).
     Finché è vuoto (null) il modello risulta "in preparazione" e la sua pagina non è raggiungibile.
   - dailyStart: ora di avvio quotidiana della run (facoltativo).
   - kind: "own" = modello del progetto, "external" = altri modelli (elencati nella pagina "Altri modelli"). */
window.HRES_CONFIG = {
  defaultModel: "wrf-fvg",
  models: {
    "wrf-fvg": {
      name: "WRF · FVG", kind: "own", timeZone: "Europe/Rome",
      // Ora (nel fuso del modello) a cui parte la run ogni giorno: serve per stimare il tempo impiegato
      // quando il manifest non contiene started_at.
      dailyStart: "06:00",
      baseUrl: "https://panini-0123.github.io/wrf-piancavallo/",
      // File con la verifica contro le stazioni (pagella.json), pubblicato nella stessa cartella delle immagini
      verification: "pagella.json"
    },
    "icon-d2":     {
      name: "ICON-D2", kind: "external", timeZone: "Europe/Rome",
      manifestFormat: "icon-d2",
      baseUrl: "https://raw.githubusercontent.com/Lollo-ipconfig/Icond2-x-Hresfvg/main/"
    },
    "icon-d2-ruc": { name: "ICON-D2-RUC", kind: "external", timeZone: "Europe/Rome", baseUrl: null },
    "icon-2i":     { name: "ICON-2I (I2)", kind: "external", timeZone: "Europe/Rome", baseUrl: null },
    "icon-ch2":    { name: "ICON-CH2",    kind: "external", timeZone: "Europe/Rome", baseUrl: null }
  }
};
