// Firebase configuration for Softveil
const firebaseConfig = {
  apiKey: "AIzaSyDmhaHTcMLCs_FmbvI6-niV1ymwkBfXJt8",
  authDomain: "softveil.firebaseapp.com",
  databaseURL: "https://softveil-default-rtdb.firebaseio.com",
  projectId: "softveil",
  storageBucket: "softveil.firebasestorage.app",
  messagingSenderId: "979686404396",
  appId: "1:979686404396:web:6779e87f6e2b4839403c89",
  measurementId: "G-Q843G4W18E"
};

if (typeof firebase !== "undefined") {
  if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
  }
  const auth = firebase.auth();
  const googleProvider = new firebase.auth.GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: "select_account" });

  window.softveilAuth = auth;
  window.softveilGoogleProvider = googleProvider;
} else {
  window.softveilAuth = null;
  window.softveilGoogleProvider = null;
}

