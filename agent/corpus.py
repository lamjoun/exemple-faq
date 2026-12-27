"""Les 5 sites FAQ embarqués (contenu statique, indexés au démarrage).

Le contenu est volontairement statique : il ne dépend d'aucun accès réseau
au démarrage, ce qui rend l'exemple reproductible. Chaque site porte une
URL publique de référence, un thème, trois questions cliquables et son
texte découpé en paragraphes.
"""

from __future__ import annotations

SITES_INITIAUX: list[dict] = [
    {
        "id": "foot-liga",
        "nom": "Football — Règlement du championnat d'Espagne",
        "theme": "Sport",
        "url": "https://www.laliga.com/",
        "description": "Classement, points, qualifications européennes et relégation.",
        "questions": [
            "Combien de points pour une victoire ?",
            "Qui est qualifié pour la Ligue des champions ?",
            "Comment départager deux clubs à égalité de points ?",
        ],
        "contenu": """Règlement du championnat d'Espagne de football.
Le classement se fait par points : une victoire rapporte 3 points, un match nul 1 point et une défaite 0 point.
La saison régulière compte 38 journées : chaque club affronte les 19 autres clubs en match aller et retour.
En cas d'égalité de points entre deux clubs, on départage par la différence de buts, puis par les buts marqués, puis par les confrontations directes.
Les 4 premiers du classement sont qualifiés pour la Ligue des champions de la saison suivante.
Les 5e et 6e du classement sont qualifiés pour la Ligue Europa. Le vainqueur de la Coupe du Roi est également qualifié pour la Ligue Europa.
Les 3 derniers du classement sont relégués en deuxième division et remplacés par les 3 premiers de deuxième division.
Le fair-play financier impose aux clubs un plafond salarial et un contrôle de leurs dépenses. Un club qui dépasse ce plafond peut être sanctionné par une amende ou une limitation de recrutement.
En cas d'annulation d'un match par la commission de compétition, le résultat est attribué sur tapis vert ou le match est rejoué selon la décision de la commission.""",
    },
    {
        "id": "sante-ameli",
        "nom": "Santé — Assurance maladie (Ameli)",
        "theme": "Santé",
        "url": "https://www.ameli.fr/assures",
        "description": "Carte Vitale, remboursements, médecin traitant et arrêt de travail.",
        "questions": [
            "Quel est le taux de remboursement d'une consultation ?",
            "Qu'est-ce que le parcours de soins coordonné ?",
            "Comment fonctionne la carte Vitale ?",
        ],
        "contenu": """Assurance maladie obligatoire en France : les règles essentielles.
La carte Vitale est une carte électronique de santé qui contient vos informations administratives et votre numéro de bénéficiaire. Elle permet au professionnel de santé de transmettre gratuitement votre feuille de soins à l'Assurance Maladie pour accélérer le remboursement. En cas de perte ou de vol, il faut demander une carte Vitale de remplacement.
L'Assurance Maladie rembourse généralement 70 % du tarif conventionnel d'une consultation chez un médecin généraliste, et 80 % des frais d'hospitalisation. Le reste, appelé ticket modérateur, peut être pris en charge par une complémentaire santé (mutuelle).
Le parcours de soins coordonné repose sur le médecin traitant. Pour être remboursé au taux normal d'une consultation chez un spécialiste, il faut être orienté par son médecin traitant. Hors parcours, le remboursement est réduit et une pénalité financière s'applique.
Le médecin traitant coordonne les soins et tient le dossier médical partagé. Chaque assuré âgé de plus de 16 ans déclare un médecin traitant auprès de l'Assurance Maladie.
En cas d'arrêt de travail pour maladie ou accident, l'Assurance Maladie verse des indemnités journalières après un délai de carence de 3 jours, sous conditions d'activité et de durée de travail. Le salarié doit transmettre l'arrêt à son employeur et à son organisme de santé.
Les affections de longue durée (ALD) permettent une prise en charge à 100 % des soins en rapport avec la maladie, sur proposition du médecin et accord du service médical.""",
    },
    {
        "id": "impots",
        "nom": "Impôts — Déclaration et prélèvement à la source",
        "theme": "Fiscalité",
        "url": "https://www.impots.gouv.fr/particulier",
        "description": "Déclaration en ligne, prélèvement à la source, paiement et pénalités.",
        "questions": [
            "Quand faut-il déclarer ses revenus en ligne ?",
            "Comment fonctionne le prélèvement à la source ?",
            "Que se passe-t-il en cas de retard de paiement ?",
        ],
        "contenu": """Impôt sur le revenu en France : déclaration et paiement.
La déclaration de revenus en ligne est obligatoire pour la plupart des foyers. Elle est ouverte au printemps, généralement d'avril à début juin, avec des dates limites qui varient selon le département et le numéro fiscal. Les usagers qui ne peuvent pas déclarer en ligne peuvent utiliser la déclaration papier, avec une date limite plus précoce.
Le prélèvement à la source consiste à retenir l'impôt sur le revenu au moment où le salaire ou le revenu est versé. Le taux est calculé par l'administration fiscale à partir de la déclaration précédente. Le salarié peut opter pour un taux neutre ou individualisé pour ses revenus.
La déclaration en ligne sert à corriger les revenus, les charges et la situation de famille. Un changement de situation (mariage, naissance, déménagement, perte d'emploi) doit être signalé dans le délai de déclaration pour mettre à jour le taux de prélèvement.
En cas de retard dans la déclaration ou le paiement, l'administration applique une majoration et des intérêts de retard. Une erreur de bonne foi peut être corrigée par une déclaration rectificative en ligne dans le délai de réclamation.
Le paiement de l'impôt peut être effectué en une seule fois ou en plusieurs acomptes mensuels par prélèvement automatique. Le contribuable peut suivre ses échéances dans son espace particulier sur impots.gouv.fr.""",
    },
    {
        "id": "logement",
        "nom": "Logement — Location et dépôt de garantie",
        "theme": "Logement",
        "url": "https://www.service-public.fr/particuliers/vosdroits/N19808",
        "description": "Bail, dépôt de garantie, préavis et état des lieux.",
        "questions": [
            "Quel est le montant maximal du dépôt de garantie ?",
            "Quel est le préavis pour quitter un logement loué vide ?",
            "Dans quel délai le dépôt de garantie doit-il être restitué ?",
        ],
        "contenu": """Location d'un logement : bail, dépôt de garantie et congé.
Le bail d'habitation est le contrat qui lie le bailleur et le locataire. Pour un logement vide, le bail est régi par la loi du 6 juillet 1989. Pour un logement meublé, le bail est régi par la loi Alur et le locataire bénéficie d'une durée minimale d'un an.
Le dépôt de garantie sert à couvrir les loyers impayés ou les dégradations. Son montant est limité à un mois de loyer en principal pour un logement loué vide, et à deux mois de loyer en principal pour un logement meublé. Dans les zones tendues, un loyer de référence peut s'appliquer.
Un état des lieux d'entrée est établi lors de la remise des clés. Il décrit l'état du logement et des équipements. L'état des lieux de sortie est établi en présence du bailleur et du locataire, ou par commissaire de justice si le locataire ne peut pas être présent.
Pour quitter un logement loué vide, le locataire doit donner congé au bailleur avec un préavis de 3 mois. Pour un logement meublé, le préavis est de 1 mois. Dans certaines zones tendues ou en cas de mutation professionnelle, le préavis peut être réduit.
Le dépôt de garantie est restitué dans un délai d'un mois à compter de la remise des clés si l'état des lieux de sortie est conforme à l'état des lieux d'entrée. Si des réparations locatives sont relevées, le délai est porté à deux mois, avec un justificatif détaillé des retenues.
Le bailleur ne peut pas retenir le dépôt de garantie pour l'usure normale du logement. Les réparations locatives, les loyers et charges impayés ou les dégradations peuvent justifier une retenue.""",
    },
    {
        "id": "travail",
        "nom": "Travail — Congés payés et démission",
        "theme": "Travail",
        "url": "https://www.service-public.fr/particuliers/vosdroits/N19806",
        "description": "Congés payés, préavis de démission, CDD et salaire minimum.",
        "questions": [
            "Combien de jours de congés payés par mois travaillé ?",
            "Quel est le préavis en cas de démission ?",
            "Quelle est la durée légale du travail ?",
        ],
        "contenu": """Droit du travail en France : congés payés, démission et durée du travail.
Tout salarié a droit à des congés payés. Le droit à congés se cumule à raison de 2,5 jours ouvrables par mois de travail effectif chez le même employeur, soit 30 jours ouvrables (5 semaines) pour une année complète. Les congés peuvent être pris selon les modalités fixées par la convention collective ou après accord de l'employeur.
La démission est la rupture du contrat de travail à l'initiative du salarié. Elle doit être notifiée par écrit à l'employeur. Le salarié doit respecter un préavis dont la durée dépend de son statut et de son ancienneté : en général 1 mois pour un agent de maîtrise, 2 mois pour un cadre, et une durée fixée par la convention collective pour les employés.
Le contrat de travail à durée déterminée (CDD) est conclu pour une durée précise ou une tâche déterminée. Il doit être écrit et comporter un motif. La durée totale d'un CDD ne peut pas dépasser 18 mois, sauf cas particuliers prévus par la loi.
La durée légale du travail est de 35 heures par semaine pour un salarié à temps plein. Les heures effectuées au-delà de cette durée sont des heures supplémentaires, qui ouvrent droit à une majoration ou à un repos compensateur.
Le salaire minimum interprofessionnel de croissance (SMIC) est revalorisé au moins une fois par an. Un salarié ne peut pas être payé en dessous du SMIC pour un temps complet. Le bulletin de paie doit mentionner le salaire brut, les cotisations et le salaire net.
Le solde de tout compte est remis au salarié à la fin du contrat. Il récapitule les sommes versées, notamment l'indemnité compensatrice de congés payés et, le cas échéant, l'indemnité de préavis.""",
    },
]

QUESTIONS_GENERIQUES = [
    "Quels sont les points clés de ce site ?",
    "Que dit ce site sur son sujet principal ?",
    "Quelles informations pratiques y trouve-t-on ?",
]

QUESTIONS_GENERIQUES_DOCUMENT = [
    "Quels sont les points clés de ce document ?",
    "Que dit ce document sur son sujet principal ?",
    "Quelles informations pratiques contient ce document ?",
]
