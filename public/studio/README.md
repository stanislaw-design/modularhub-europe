# Salon pokazowy

Modele Cove powstają w metrach, przodem do osi +Z. Aby odtworzyć modele, uruchom w katalogu projektu z Blenderem 5.3 w PATH

```sh
node scripts/studio-seating.mjs
blender -b -t 5 --factory-startup --python-exit-code 1 -P scripts/studio-models.py
```

Pierwszy skrypt zapisuje fotel i bazową siatkę kanapy z wypustkami i zacienieniem wierzchołków. Blender modeluje zagniecenia tapicerki, symuluje tkaninę przypiętą do szyny przez 25 klatek oraz tworzy roślinę i dekoracje na blat. Pliki GLB zawierają statyczne siatki. Nazwy materiałów sterują teksturami i zmianą kolorów w kreatorze. Po zmianie modeli przelicz oświetlenie zgodnie z instrukcją poniżej.

Źródła map PBR na licencji [CC0](https://docs.ambientcg.com/license/)

- [Fabric083](https://ambientcg.com/view?id=Fabric083) – skan fotometryczny, wersja 1K JPG. Kolor splotu zneutralizowano, aby zachować barwy z kreatora.
- [Wood092](https://ambientcg.com/view?id=Wood092) – fotogrametria powierzchni, wersja 2K JPG. Z tego samego skanu powstały ciągłe usłojenie i wariant z podziałem na deski. Nazwa oak oznacza wykończenie w aplikacji, gatunek zeskanowanego drewna nie został potwierdzony.

Aby odtworzyć tekstury, rozpakuj pliki Color, NormalGL i Roughness z obu zestawów do tmp/salon i uruchom `node scripts/studio-finishes.mjs tmp/salon` z katalogu projektu.

## Oświetlenie salonu

Panorama [Meadow z Poly Haven](https://polyhaven.com/a/meadow) (CC0) służy jako źródło światła w Cycles i widok za oknami. Pobierz EXR 4K do `tmp/cycles/meadow.exr`. Z katalogu projektu uruchom poniższe polecenia z Blenderem 5.3 w PATH oraz Pythonem z NumPy i SciPy.

```sh
node scripts/studio-prepare.mjs
blender -b -t 4 --factory-startup --python-exit-code 1 -P scripts/studio-bake.py -- 64
python scripts/studio-pack.py
node -e "require('sharp')('tmp/cycles/meadow.jpg').webp({quality:89}).toFile('public/studio/meadow.webp')"
```

Plik `showroom.bin` zawiera światło rozproszone odbite od powierzchni, przypisane do wierzchołków. Po zmianie geometrii, materiałów lub świateł salonu pokazowego powtórz proces i uruchom testy modułu. Inny układ w edytorze korzysta z oświetlenia podglądowego. Atrybut `data-lighting` na canvasie spaceru pokazuje `cycles` albo `preview`.
