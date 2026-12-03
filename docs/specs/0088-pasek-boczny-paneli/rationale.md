# 0088. Pasek boczny paneli: uzasadnienie

## Context

Paski boczne panelu producenta (`ProducerPanelSidebar`) i inwestora (`ClientPanelSidebar`) działają, ale dół menu to pięć elementów w czterech różnych stylach (wiersz menu Pomoc, goły link Strona główna, ikony motywu i języka, przycisk Wyloguj). Nigdzie nie widać, kto jest zalogowany. Oba paski robią to samo trochę inaczej (różne wysokości przycisków), a każdy element ma dwie wersje, bo pasek można zwinąć do samych ikon.

Użytkownicy (z rozmowy z właścicielem produktu, 2026-11-21):
- **Producent** to polska firma budująca domy modułowe, a wkrótce także firmy z innych krajów. Głównym zadaniem jest przejrzenie nowych zapytań ModularProjects; zwykłe zapytania przez jakiś czas będą puste. Producent wchodzi z maila o nowym zapytaniu, często na telefonie, prosto w jedno ogłoszenie. Dłużej siedzi tylko przy składaniu oferty i dodawaniu projektów, raczej przy komputerze. Firma może mieć kilku użytkowników (`producer_member`).
- **Inwestor** to firma zamawiająca kilka do kilkudziesięciu domów. Jego główna praca to też ModularProjects, a dostęp do niego wymaga weryfikacji firmy.
- **Admin** to głównie właściciel produktu plus ewentualnie kolejna osoba; godziny pracy nad szerokimi tabelami.

Zasada nadrzędna: każdy element w pasku musi wnosić realną wartość dla użytkownika, nic „bo tak się robi”.

Ograniczenia z kodu:
- Licznik ModularProjects u producenta liczy ogłoszenia bez własnej wyceny. Ogłoszenie, które producent przejrzał i świadomie odpuścił, wisi w liczniku na zawsze, więc liczba szybko przestaje znaczyć cokolwiek.
- Inwestor nie ma żadnego sygnału o nowej wycenie ModularProjects (wyceny widzi po `published_to_client_at`).
- Profil zdolności producenta i weryfikacja firmy inwestora to bramki: bez zatwierdzenia ModularProjects nie działa.
- Język maili producenta jest zapisany na firmie, język maili inwestora przy każdym zapytaniu (`contact_locale`, wybierany przez doradcę według spec 0070 AC-20).
- Istnieje sprawdzony wzór zapisu „obejrzane” bez fałszywych odczytów przy prefetchu (`offer.clientViewedAt`, `MarkOfferViewed`).

## Options considered

### Option 1: Poprawki w miejscu, licznik od ostatniej wizyty na liście

Każdy pasek porządkujemy osobno (przenosimy elementy do prostego rozwijanego menu w każdym z plików), a „nowe” liczymy jako ogłoszenia nowsze od jednej daty `board_last_seen_at` na producencie.

**Pros**:
- Najmniej nowego kodu i najprostsza migracja (jedna kolumna).
- Nie trzeba nowego folderu komponentów.

**Cons**:
- Samo wejście na listę zeruje licznik, choć nic nie zostało otwarte, więc licznik dalej kłamie, tylko w drugą stronę.
- Nie da się pokazać na liście, które ogłoszenie jest nowe.
- Trzy kopie tego samego menu, które już dziś się rozjechały.

### Option 2: Wspólne menu konta i pomocy, „otwarte” zapisywane na osobę

Nowy folder `components/panel/` z menu konta, menu pomocy i belką mobilną, używany przez trzy panele z parametrem `surface`. Producent zapisuje otwarcie ogłoszenia w tabeli `project_request_view` (na osobę), inwestor obejrzenie wyceny w kolumnie `project_quote.client_viewed_at`.

**Pros**:
- Licznik i etykieta „Nowe” mają jedną, uczciwą definicję.
- Każdy członek firmy ma własne „nowe”, jak w Linear.
- Jeden komponent dla trzech paneli, kolejna zmiana to jedno miejsce.
- Reużywa sprawdzony wzór `MarkOfferViewed`.

**Cons**:
- Nowa tabela, która rośnie bez czyszczenia.
- Więcej pracy niż poprawki w miejscu (nowy folder, przepisanie trzech pasków).

### Option 3: Jedna wspólna powłoka panelu (cały pasek sterowany danymi)

Jeden komponent `PanelShell` zastępuje trzy paski w całości: nawigacja, belka mobilna i dolny rząd z konfiguracji.

**Pros**:
- Najmniej powtórzeń w całym kodzie.

**Cons**:
- Nawigacja admina (9 grup z zakładkami, zwijanie) różni się od pozostałych na tyle, że konfiguracja szybko obrasta wyjątkami.
- Duża zmiana naraz, bez wartości dla użytkownika ponad Option 2.

## Rationale

Option 2, bo problem leży w dwóch miejscach: w dole paska (brak hierarchii) i w licznikach (pokazują rzeczy już widziane). Option 1 naprawia pierwsze, ale drugie tylko zamienia: data ostatniej wizyty zeruje licznik bez otwierania czegokolwiek, a producent wchodzący z maila prosto w jedno ogłoszenie nie zobaczyłby, które z pozostałych są nowe. Option 3 rozwiązuje problem, którego nie mamy: nawigacje trzech paneli różnią się z dobrego powodu, wspólny jest tylko dolny rząd.

Zapis na osobę zamiast na firmę, bo firmy producentów mogą mieć kilku użytkowników, a „nowe” to pytanie „czego ja jeszcze nie widziałem”. U inwestora wystarcza kolumna na wycenie, bo konto inwestora to jedna osoba, a kolumna powtarza istniejący wzór `offer.clientViewedAt`.

Pozostałe decyzje z rozmowy:
- **Bez zwijania u producenta i inwestora**: przy pięciu pozycjach i pracy głównie z linku w mailu zwijanie nie daje miejsca, którego ktoś potrzebuje, a podwaja każdy element. Admin je zachowuje, bo tam są szerokie tabele i długie sesje.
- **Bez dolnego paska na telefonie**: producent na telefonie trafia w jedno ogłoszenie z maila i rzadko przechodzi między działami; dolny pasek dublowałby się z paskiem adresu Safari i walczył o miejsce z formularzem oferty. Kropka na przycisku menu i link powrotny dają tę samą wartość taniej.
- **„Moce produkcyjne” zostają w nawigacji**: to bramka do głównej funkcji, a menu konta gwarantuje zapomnienie. Kropka tylko przy statusach wymagających działania; kropka za „dawno nieaktualizowane” świeciłaby u wszystkich na stałe.
- **Jeden wybór języka**: dla producenta panel w jednym języku i maile w drugim to w praktyce pomyłka. U inwestora maile zostają przy języku zapytania, bo jeden inwestor może prowadzić inwestycje w różnych krajach z różnymi ludźmi.
- **Telefon jako stała w kodzie**: właściciel produktu wybrał stałą zamiast zmiennych środowiskowych. Numer i osoba zmieniają się rzadko, a stała nie może „zniknąć” przez brak zmiennej na produkcji.
- **Kropka weryfikacji inwestora także przy `not_submitted`**: rekomendacja brzmiała „tylko przy `rejected`”, bo `not_submitted` to stan początkowy każdego inwestora i kropka świecąca od pierwszego logowania łatwo staje się szumem. Właściciel produktu wybrał mocniejsze popychanie do weryfikacji, co ma sens po zwrocie na B2B, gdzie praktycznie każdy inwestor ma korzystać z ModularProjects. Koszt jest zapisany w Consequences.
- **`Popover` dla menu konta, `Menu` dla pomocy**: menu konta miesza linki, grupy radio (motyw, język) i formularz wylogowania, a `Menu` z Headless UI zakłada same pozycje do kliknięcia. Druga opcja (wszystko jako `Menu`) wymusiłaby osobne podmenu na motyw i język, czyli więcej kliknięć.
- **Komponenty w `components/panel/`**, nie w `components/ui/`: `ui` jest bez domeny, a menu konta zna sesję, wylogowanie i role.
