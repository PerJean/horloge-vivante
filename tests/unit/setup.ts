// Garde-fou : si le fuseau n'est pas Europe/Paris, les tests de changement d'heure n'ont aucun sens.
const probe = new Date(2027, 2, 28, 2, 30); // 2h30 n'existe pas le 28/03/2027 → avance à 3h30
if (probe.getHours() !== 3) {
  throw new Error(`Les tests doivent tourner avec TZ=Europe/Paris (heure obtenue : ${probe.getHours()})`);
}
