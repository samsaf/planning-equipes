"use client";

/**
 * L'état du planning, lu par l'API et tenu à jour en direct : l'écran demande très souvent
 * au serveur « quelque chose a-t-il été écrit depuis la version que j'affiche ? ». Tant que
 * non, la réponse tient en une ligne ; dès que oui, il reçoit le nouvel état et met en
 * évidence les cases qui ont changé. Chaque écriture (interface, générateur, Claude) arrive
 * donc ici sans recharger la page.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { EvenementJournal, Instantane, RapportEnregistre } from "@/application/depot";
import type { Etat } from "@/domaine/types";
import { aujourdhuiAParis } from "@/infra/horloge";
import { casesChangees } from "./etatLocal";

export type { EvenementJournal, RapportEnregistre };

export interface Direct {
  statut: "chargement" | "pret" | "erreur";
  etat: Etat | null;
  /** La date du jour à Paris, connue une fois dans le navigateur. */
  aujourdhui: string | null;
  /** Les derniers événements, le plus récent d'abord. */
  journal: EvenementJournal[];
  rapports: RapportEnregistre[];
  connexion: "en_cours" | "en_direct" | "interrompue";
  /** Les cases qui viennent de changer (clé « service|jour|créneau »). */
  recents: ReadonlySet<string>;
  /** Le dernier événement arrivé en direct, depuis l'ouverture de l'écran. */
  dernier: EvenementJournal | null;
  recharger: () => void;
  /** Affichage immédiat d'une modification, avant la confirmation du serveur. */
  modifier: (changement: (etat: Etat) => Etat) => void;
}

/** L'écart entre deux questions au serveur : une écriture apparaît en moins d'une seconde. */
const INTERVALLE_MS = 700;
const ATTENTE_MAXIMALE_MS = 8000;
const PAUSE_MAXIMALE_APRES_ECHEC_MS = 5000;
/** Un raté isolé ne mérite pas une alerte : on prévient au troisième de suite. */
const ECHECS_AVANT_ALERTE = 3;
const DUREE_MISE_EN_EVIDENCE_MS = 2000;

type Reponse =
  | { ok: true; inchange: true; version: number }
  | ({ ok: true; inchange: false } & Instantane)
  | { ok: false; message: string };

export function usePlanningEnDirect(du: string, au: string): Direct {
  const [statut, setStatut] = useState<Direct["statut"]>("chargement");
  const [etat, setEtat] = useState<Etat | null>(null);
  const [aujourdhui, setAujourdhui] = useState<string | null>(null);
  const [journal, setJournal] = useState<EvenementJournal[]>([]);
  const [rapports, setRapports] = useState<RapportEnregistre[]>([]);
  const [connexion, setConnexion] = useState<Direct["connexion"]>("en_cours");
  const [recents, setRecents] = useState<ReadonlySet<string>>(new Set());
  const [dernier, setDernier] = useState<EvenementJournal | null>(null);

  /** Relance la lecture tout de suite, sans attendre le prochain tour. */
  const relance = useRef<(() => void) | null>(null);

  const mettreEnEvidence = useCallback((cles: string[]) => {
    if (cles.length === 0) return;
    setRecents((avant) => new Set([...avant, ...cles]));
    window.setTimeout(() => {
      setRecents((avant) => {
        const apres = new Set(avant);
        for (const c of cles) apres.delete(c);
        return apres;
      });
    }, DUREE_MISE_EN_EVIDENCE_MS);
  }, []);

  useEffect(() => {
    let actif = true;
    let minuterie: number | undefined;
    let enCours: AbortController | undefined;
    /** Ce que le serveur a rendu en dernier pour cette fenêtre. */
    let connu: { version: number; etat: Etat; teteDuJournal: string | null } | null = null;
    let echecs = 0;

    const appliquer = (lu: Instantane) => {
      const tete = lu.journal[0] ?? null;
      if (connu) {
        mettreEnEvidence(casesChangees(connu.etat, lu.etat));
        if (tete && tete.id !== connu.teteDuJournal) setDernier(tete);
      }
      connu = { version: lu.version, etat: lu.etat, teteDuJournal: tete?.id ?? null };
      setEtat(lu.etat);
      setJournal(lu.journal);
      setRapports(lu.rapports);
      setAujourdhui(aujourdhuiAParis());
      setStatut("pret");
    };

    const interroger = async () => {
      window.clearTimeout(minuterie);
      enCours?.abort();
      const controle = new AbortController();
      enCours = controle;
      const delai = window.setTimeout(() => controle.abort(), ATTENTE_MAXIMALE_MS);
      let pause = INTERVALLE_MS;
      try {
        const demande = new URLSearchParams({ du, au });
        if (connu) demande.set("version", String(connu.version));
        const reponse = await fetch(`/api/etat?${demande}`, { signal: controle.signal, cache: "no-store" });
        const lu = (await reponse.json()) as Reponse;
        if (!actif || enCours !== controle) return;
        if (!lu.ok) throw new Error(lu.message);
        echecs = 0;
        setConnexion("en_direct");
        if (!lu.inchange) appliquer(lu);
      } catch (erreur) {
        // Remplacée par une relance, ou écran fermé : ce n'est pas un échec.
        if (!actif || enCours !== controle) return;
        echecs += 1;
        console.error("[planning] lecture impossible", erreur);
        if (echecs >= ECHECS_AVANT_ALERTE) setConnexion("interrompue");
        if (!connu && echecs >= 2) setStatut("erreur");
        pause = Math.min(INTERVALLE_MS * 2 ** echecs, PAUSE_MAXIMALE_APRES_ECHEC_MS);
      } finally {
        window.clearTimeout(delai);
      }
      // Onglet masqué : on se tait, et on reprend dès qu'il revient au premier plan.
      if (!document.hidden) minuterie = window.setTimeout(interroger, pause);
    };

    const auRetour = () => {
      if (!document.hidden) void interroger();
    };

    relance.current = () => void interroger();
    document.addEventListener("visibilitychange", auRetour);
    void interroger();

    return () => {
      actif = false;
      relance.current = null;
      window.clearTimeout(minuterie);
      enCours?.abort();
      document.removeEventListener("visibilitychange", auRetour);
    };
  }, [du, au, mettreEnEvidence]);

  const modifier = useCallback((changement: (etat: Etat) => Etat) => {
    setEtat((avant) => (avant ? changement(avant) : avant));
  }, []);

  const recharger = useCallback(() => {
    setStatut((avant) => (avant === "erreur" ? "chargement" : avant));
    relance.current?.();
  }, []);

  return { statut, etat, aujourdhui, journal, rapports, connexion, recents, dernier, recharger, modifier };
}
