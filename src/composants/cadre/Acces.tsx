"use client";

/**
 * L'accès en écriture, partagé par tout l'écran. Sans code de démonstration,
 * l'application est en lecture seule. Le code s'échange contre un cookie que le
 * navigateur ne peut pas lire : ici on sait seulement « oui » ou « non ».
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Bouton, Champ } from "@/composants/charte";
import styles from "./cadre.module.css";

interface Acces {
  /** null tant qu'on ne sait pas encore. */
  ecriture: boolean | null;
  /** Ouvre la saisie du code. */
  demander: () => void;
  verrouiller: () => Promise<void>;
}

const Contexte = createContext<Acces>({ ecriture: null, demander: () => {}, verrouiller: async () => {} });

export const useAcces = () => useContext(Contexte);

export function FournisseurAcces({ children }: { children: ReactNode }) {
  const [ecriture, setEcriture] = useState<boolean | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const dialogue = useRef<HTMLDialogElement>(null);
  const champ = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let actif = true;
    fetch("/api/acces")
      .then((reponse) => reponse.json())
      .then((corps: { ecriture?: boolean }) => actif && setEcriture(corps.ecriture === true))
      .catch(() => actif && setEcriture(false));
    return () => {
      actif = false;
    };
  }, []);

  const demander = useCallback(() => {
    setErreur(null);
    champ.current?.reset();
    dialogue.current?.showModal();
  }, []);

  const verrouiller = useCallback(async () => {
    await fetch("/api/acces", { method: "DELETE" }).catch(() => undefined);
    setEcriture(false);
  }, []);

  async function valider(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const code = String(new FormData(evenement.currentTarget).get("code") ?? "");
    setEnvoi(true);
    try {
      const reponse = await fetch("/api/acces", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const corps = (await reponse.json()) as { ecriture?: boolean; message?: string };
      if (corps.ecriture) {
        setEcriture(true);
        dialogue.current?.close();
      } else {
        setErreur(corps.message ?? "Code non reconnu. Saisissez le code de démonstration.");
      }
    } catch {
      setErreur("Le serveur ne répond pas. Réessayez.");
    } finally {
      setEnvoi(false);
    }
  }

  const valeur = useMemo(() => ({ ecriture, demander, verrouiller }), [ecriture, demander, verrouiller]);

  return (
    <Contexte.Provider value={valeur}>
      {children}
      <dialog ref={dialogue} className={styles.dialogue} aria-labelledby="titre-acces">
        <form ref={champ} onSubmit={valider} className={styles.dialogueCorps}>
          <h2 id="titre-acces" className={styles.dialogueTitre}>
            Activer la modification
          </h2>
          <p className={styles.dialogueTexte}>
            Le planning est en lecture seule. Saisissez le code de démonstration pour le modifier.
          </p>
          <Champ
            label="Code de démonstration"
            name="code"
            type="password"
            autoComplete="off"
            required
            autoFocus
            erreur={erreur ?? undefined}
          />
          <div className={styles.dialogueActions}>
            <Bouton type="submit" disabled={envoi}>
              Activer la modification
            </Bouton>
            <Bouton variante="discret" onClick={() => dialogue.current?.close()}>
              Annuler
            </Bouton>
          </div>
        </form>
      </dialog>
    </Contexte.Provider>
  );
}
