// Spec 0088 AC-5: jedna osoba i jeden numer do pomocy, wspólne dla menu „?” w panelach,
// stron Pomocy i stopki maili. Zmiana osoby albo numeru to zmiana tylko tutaj.
export const SUPPORT_CONTACT_NAME = "Stanisław";
export const SUPPORT_PHONE = "+48 505 753 683";

// Numer w formacie linku tel: (bez spacji).
export const SUPPORT_PHONE_HREF = `tel:${SUPPORT_PHONE.replace(/\s/g, "")}`;
