void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println("=== GPIO TEST TFT CHAN MOI ===");
  Serial.println("SCL=21 SDA=47 CS=41 DC=40 RES=45");
  pinMode(21, OUTPUT);
  pinMode(47, OUTPUT);
  pinMode(41, OUTPUT);
  pinMode(40, OUTPUT);
  pinMode(45, OUTPUT);
}

void loop() {
  int pins[5] = {21, 47, 41, 40, 45};
  const char* names[5] = {"SCL=21", "SDA=47", "CS=41", "DC=40", "RES=45"};
  for (int i = 0; i < 5; i++) {
    digitalWrite(pins[i], HIGH);
    Serial.print("[GPIO] ");
    Serial.print(names[i]);
    Serial.println(" HIGH - 3.3V");
    delay(1500);
    digitalWrite(pins[i], LOW);
    Serial.print("[GPIO] ");
    Serial.print(names[i]);
    Serial.println(" LOW - 0V");
    delay(1500);
  }
  Serial.println("[GPIO] Het 1 vong 5 chan, lap lai...");
}