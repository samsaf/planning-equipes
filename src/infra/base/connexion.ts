/**
 * La connexion à la base passe toujours par TLS avec vérification complète du certificat.
 * Neon fournit `sslmode=require` ; on l'écrit en toutes lettres pour que le comportement
 * ne dépende pas de la version du pilote.
 */
export function connexionVerifiee(url: string): string {
  const adresse = new URL(url.trim().replace(/^"(.*)"$/, "$1"));
  adresse.searchParams.set("sslmode", "verify-full");
  return adresse.toString();
}
