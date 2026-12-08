# Champ

Ajout écran : champ de saisie avec libellé, aide et message d'erreur reliés au champ.

- Fournir : `label` (toujours visible, pas de placeholder à la place), `aide` facultative, `erreur` quand la saisie est refusée, et les attributs d'un `<input>`.
- L'erreur dit quoi faire : « Saisissez une date au format JJ/MM/AAAA ». Elle s'affiche en `erreur` et le champ est marqué `aria-invalid`.
- Bordure `bordure-champ`, anneau `focus` au clavier.
