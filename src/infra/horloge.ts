/** La date du jour à Paris, au format AAAA-MM-JJ : la démo se cale dessus. */
export function aujourdhuiAParis(maintenant: Date = new Date()): string {
  // Le format « en-CA » donne directement AAAA-MM-JJ.
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(maintenant);
}
