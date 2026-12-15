# Salon pokazowy

Modele Cove powstają w metrach, przodem do osi +Z. Polecenie `node scripts/studio-seating.mjs` generuje geometrię i zapisuje zacienienie w kolorach wierzchołków GLB. Materiały są przypisywane przez aplikację według nazw części.

Źródła map PBR na licencji [CC0](https://docs.ambientcg.com/license/)

- [Fabric083](https://ambientcg.com/view?id=Fabric083) – skan fotometryczny, wersja 1K JPG. Kolor splotu zneutralizowano, aby zachować barwy z kreatora.
- [Wood092](https://ambientcg.com/view?id=Wood092) – fotogrametria powierzchni, wersja 2K JPG. Z tego samego skanu powstały ciągłe usłojenie i wariant z podziałem na deski. Nazwa oak oznacza wykończenie w aplikacji, gatunek zeskanowanego drewna nie został potwierdzony.

Aby odtworzyć tekstury, rozpakuj pliki Color, NormalGL i Roughness z obu zestawów do tmp/salon i uruchom `node scripts/studio-finishes.mjs tmp/salon` z katalogu projektu.
