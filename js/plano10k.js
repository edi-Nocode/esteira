/* Ritmo · Plano pronto: 10 km em menos de 60 min, 12 semanas, 3 treinos na esteira e 1 na rua. Mesmo formato JSON aceito em "Adicionar plano" */
const PLANO_10K = {
"planMetadata": {"planName":"Plano 10km Sub-60 (Híbrido Esteira + Rua)","goalDistanceKm":10,"goalTimeMinutes":60,"targetPaceMinPerKm":"5:55","totalWeeks":12,"sessionsPerWeek":4,"defaultTreadmillInclinePercent":1,"paceAndSpeedZones":{"treadmillKmh":{"easy":{"min":8.5,"max":9.2},"moderateRacePace":{"min":9.8,"max":10.2},"hardIntervals":{"min":10.8,"max":12}},"outdoorMinPerKm":{"easy":{"min":"6:20","max":"7:05"},"targetSub60":{"min":"5:50","max":"5:58"}}}},
"phases": [{"phaseNumber":1,"name":"Construção de Resistência","weeksRange":[1,6],"objective":"Ensinar o corpo a correr 10 km seguidos na rua sem parar, priorizando volume seguro."},{"phaseNumber":2,"name":"Velocidade e Ritmo Sub-60","weeksRange":[7,12],"objective":"Aumentar a velocidade sustentada para cruzar os 10 km abaixo de 60 minutos."}],
"weeks": [
  {"week":1,"phase":1,"isDeload":false,"workouts":[
    {"day":1,"environment":"treadmill","type":"base_easy","title":"Rodagem Base Leve","inclinePercent":1,"blocks":[{"segment":"main","durationMin":30,"targetSpeedKmh":8.5,"notes":"Ritmo contínuo e confortável"}]},
    {"day":2,"environment":"treadmill","type":"intervals","title":"Intervalado de Ritmo","inclinePercent":1,"blocks":[{"segment":"warmup","durationMin":5,"targetSpeedKmh":7.5},{"segment":"intervals","repetitions":5,"workDurationSec":180,"workSpeedKmh":10.8,"restDurationSec":90,"restSpeedKmh":6,"restType":"jog_or_walk"},{"segment":"cooldown","durationMin":5,"targetSpeedKmh":7}]},
    {"day":3,"environment":"treadmill","type":"strength_incline","title":"Rodagem Leve + Inclinação","blocks":[{"segment":"main_flat","durationMin":20,"inclinePercent":1,"targetSpeedKmh":8.5},{"segment":"incline_intervals","repetitions":4,"workDurationSec":120,"workInclinePercent":3,"workSpeedKmh":8.5,"restDurationSec":60,"restInclinePercent":1,"restSpeedKmh":8}]},
    {"day":4,"environment":"outdoor","type":"long_run","title":"Longão na Rua","blocks":[{"segment":"main","distanceKm":5,"targetPaceRange":["6:40","7:00"],"notes":"Contínuo sem caminhar"}]}
  ]},
  {"week":2,"phase":1,"isDeload":false,"workouts":[
    {"day":1,"environment":"treadmill","type":"base_easy","title":"Rodagem Base Leve","inclinePercent":1,"blocks":[{"segment":"main","durationMin":35,"targetSpeedKmh":8.6}]},
    {"day":2,"environment":"treadmill","type":"intervals","title":"Intervalado de Ritmo","inclinePercent":1,"blocks":[{"segment":"warmup","durationMin":5,"targetSpeedKmh":7.5},{"segment":"intervals","repetitions":6,"workDurationSec":180,"workSpeedKmh":10.8,"restDurationSec":90,"restSpeedKmh":6,"restType":"jog_or_walk"},{"segment":"cooldown","durationMin":5,"targetSpeedKmh":7}]},
    {"day":3,"environment":"treadmill","type":"strength_incline","title":"Rodagem Leve + Inclinação","blocks":[{"segment":"main_flat","durationMin":25,"inclinePercent":1,"targetSpeedKmh":8.6},{"segment":"incline_intervals","repetitions":4,"workDurationSec":120,"workInclinePercent":3,"workSpeedKmh":8.6,"restDurationSec":60,"restInclinePercent":1,"restSpeedKmh":8}]},
    {"day":4,"environment":"outdoor","type":"long_run","title":"Longão na Rua","blocks":[{"segment":"main","distanceKm":6,"targetPaceRange":["6:40","7:00"]}]}
  ]},
  {"week":3,"phase":1,"isDeload":false,"workouts":[
    {"day":1,"environment":"treadmill","type":"base_easy","title":"Rodagem Base Leve","inclinePercent":1,"blocks":[{"segment":"main","durationMin":35,"targetSpeedKmh":8.8}]},
    {"day":2,"environment":"treadmill","type":"intervals","title":"Intervalado de Ritmo","inclinePercent":1,"blocks":[{"segment":"warmup","durationMin":5,"targetSpeedKmh":7.5},{"segment":"intervals","repetitions":5,"workDurationSec":240,"workSpeedKmh":11,"restDurationSec":120,"restSpeedKmh":6.5,"restType":"jog"},{"segment":"cooldown","durationMin":5,"targetSpeedKmh":7}]},
    {"day":3,"environment":"treadmill","type":"strength_incline","title":"Rodagem Leve + Inclinação","blocks":[{"segment":"main_flat","durationMin":25,"inclinePercent":1,"targetSpeedKmh":8.8},{"segment":"incline_intervals","repetitions":5,"workDurationSec":120,"workInclinePercent":3.5,"workSpeedKmh":8.6,"restDurationSec":60,"restInclinePercent":1,"restSpeedKmh":8}]},
    {"day":4,"environment":"outdoor","type":"long_run","title":"Longão na Rua","blocks":[{"segment":"main","distanceKm":7,"targetPaceRange":["6:35","6:55"]}]}
  ]},
  {"week":4,"phase":1,"isDeload":true,"workouts":[
    {"day":1,"environment":"treadmill","type":"recovery","title":"Rodagem Regenerativa","inclinePercent":1,"blocks":[{"segment":"main","durationMin":25,"targetSpeedKmh":8.5}]},
    {"day":2,"environment":"treadmill","type":"intervals","title":"Intervalado Reduzido","inclinePercent":1,"blocks":[{"segment":"warmup","durationMin":5,"targetSpeedKmh":7.5},{"segment":"intervals","repetitions":4,"workDurationSec":180,"workSpeedKmh":10.8,"restDurationSec":90,"restSpeedKmh":6,"restType":"jog_or_walk"},{"segment":"cooldown","durationMin":5,"targetSpeedKmh":7}]},
    {"day":3,"environment":"treadmill","type":"recovery","title":"Rodagem Regenerativa Plana","inclinePercent":1,"blocks":[{"segment":"main","durationMin":25,"targetSpeedKmh":8.5,"notes":"Sem blocos de inclinação"}]},
    {"day":4,"environment":"outdoor","type":"long_run_deload","title":"Longão Regenerativo na Rua","blocks":[{"segment":"main","distanceKm":5,"targetPaceRange":["6:45","7:05"],"notes":"Corrida solta"}]}
  ]},
  {"week":5,"phase":1,"isDeload":false,"workouts":[
    {"day":1,"environment":"treadmill","type":"base_easy","title":"Rodagem Base Leve","inclinePercent":1,"blocks":[{"segment":"main","durationMin":40,"targetSpeedKmh":8.8}]},
    {"day":2,"environment":"treadmill","type":"intervals","title":"Intervalado de Ritmo","inclinePercent":1,"blocks":[{"segment":"warmup","durationMin":5,"targetSpeedKmh":7.5},{"segment":"intervals","repetitions":5,"workDurationSec":240,"workSpeedKmh":11.2,"restDurationSec":120,"restSpeedKmh":6.5,"restType":"jog"},{"segment":"cooldown","durationMin":5,"targetSpeedKmh":7}]},
    {"day":3,"environment":"treadmill","type":"strength_incline","title":"Rodagem Leve + Inclinação","blocks":[{"segment":"main_flat","durationMin":30,"inclinePercent":1,"targetSpeedKmh":8.8},{"segment":"incline_intervals","repetitions":5,"workDurationSec":120,"workInclinePercent":3.5,"workSpeedKmh":8.8,"restDurationSec":60,"restInclinePercent":1,"restSpeedKmh":8}]},
    {"day":4,"environment":"outdoor","type":"long_run","title":"Longão na Rua","blocks":[{"segment":"main","distanceKm":8.5,"targetPaceRange":["6:30","6:50"]}]}
  ]},
  {"week":6,"phase":1,"isDeload":false,"workouts":[
    {"day":1,"environment":"treadmill","type":"base_easy","title":"Rodagem Base Leve","inclinePercent":1,"blocks":[{"segment":"main","durationMin":35,"targetSpeedKmh":8.8}]},
    {"day":2,"environment":"treadmill","type":"intervals","title":"Intervalado de Ritmo","inclinePercent":1,"blocks":[{"segment":"warmup","durationMin":5,"targetSpeedKmh":7.5},{"segment":"intervals","repetitions":4,"workDurationSec":240,"workSpeedKmh":11.2,"restDurationSec":120,"restSpeedKmh":6.5,"restType":"jog"},{"segment":"cooldown","durationMin":5,"targetSpeedKmh":7}]},
    {"day":3,"environment":"treadmill","type":"base_easy","title":"Rodagem Contínua Leve","inclinePercent":1,"blocks":[{"segment":"main","durationMin":30,"targetSpeedKmh":8.8}]},
    {"day":4,"environment":"outdoor","type":"milestone_10k","title":"Marco: Primeiros 10 km Contínuos na Rua","blocks":[{"segment":"main","distanceKm":10,"targetPaceRange":["6:18","6:36"],"notes":"Foco em completar os 10 km sem parar (~63 a 66 min)"}]}
  ]},
  {"week":7,"phase":2,"isDeload":false,"workouts":[
    {"day":1,"environment":"treadmill","type":"base_easy","title":"Rodagem Base Leve","inclinePercent":1,"blocks":[{"segment":"main","durationMin":40,"targetSpeedKmh":9}]},
    {"day":2,"environment":"treadmill","type":"speed_intervals","title":"Tiros Rápidos","inclinePercent":1,"blocks":[{"segment":"warmup","durationMin":5,"targetSpeedKmh":7.8},{"segment":"intervals","repetitions":6,"workDurationSec":180,"workSpeedKmh":11.5,"restDurationSec":90,"restSpeedKmh":6.5,"restType":"jog"},{"segment":"cooldown","durationMin":5,"targetSpeedKmh":7.5}]},
    {"day":3,"environment":"treadmill","type":"tempo_run","title":"Tempo Run (Ritmo de Prova)","inclinePercent":1,"blocks":[{"segment":"warmup","durationMin":10,"targetSpeedKmh":8.5},{"segment":"tempo","durationMin":15,"targetSpeedKmh":10},{"segment":"cooldown","durationMin":5,"targetSpeedKmh":7.5}]},
    {"day":4,"environment":"outdoor","type":"progressive_long_run","title":"Longão Específico com Fechamento Forte","blocks":[{"segment":"easy_part","distanceKm":5,"targetPaceRange":["6:25","6:35"]},{"segment":"race_pace_finish","distanceKm":3,"targetPaceRange":["5:50","5:58"]}]}
  ]},
  {"week":8,"phase":2,"isDeload":true,"workouts":[
    {"day":1,"environment":"treadmill","type":"recovery","title":"Rodagem Regenerativa","inclinePercent":1,"blocks":[{"segment":"main","durationMin":30,"targetSpeedKmh":8.8}]},
    {"day":2,"environment":"treadmill","type":"speed_intervals","title":"Tiros Rápidos Reduzidos","inclinePercent":1,"blocks":[{"segment":"warmup","durationMin":5,"targetSpeedKmh":7.8},{"segment":"intervals","repetitions":5,"workDurationSec":180,"workSpeedKmh":11.5,"restDurationSec":90,"restSpeedKmh":6.5,"restType":"jog"},{"segment":"cooldown","durationMin":5,"targetSpeedKmh":7.5}]},
    {"day":3,"environment":"treadmill","type":"recovery","title":"Rodagem Regenerativa","inclinePercent":1,"blocks":[{"segment":"main","durationMin":30,"targetSpeedKmh":8.8}]},
    {"day":4,"environment":"outdoor","type":"long_run_deload","title":"Longão Leve na Rua","blocks":[{"segment":"main","distanceKm":6,"targetPaceRange":["6:30","6:45"]}]}
  ]},
  {"week":9,"phase":2,"isDeload":false,"workouts":[
    {"day":1,"environment":"treadmill","type":"base_easy","title":"Rodagem Base Leve","inclinePercent":1,"blocks":[{"segment":"main","durationMin":40,"targetSpeedKmh":9}]},
    {"day":2,"environment":"treadmill","type":"speed_intervals","title":"Tiros Rápidos","inclinePercent":1,"blocks":[{"segment":"warmup","durationMin":5,"targetSpeedKmh":7.8},{"segment":"intervals","repetitions":5,"workDurationSec":240,"workSpeedKmh":11.5,"restDurationSec":120,"restSpeedKmh":6.5,"restType":"jog"},{"segment":"cooldown","durationMin":5,"targetSpeedKmh":7.5}]},
    {"day":3,"environment":"treadmill","type":"tempo_run","title":"Tempo Run (Ritmo de Prova)","inclinePercent":1,"blocks":[{"segment":"warmup","durationMin":10,"targetSpeedKmh":8.5},{"segment":"tempo","durationMin":20,"targetSpeedKmh":10.1},{"segment":"cooldown","durationMin":5,"targetSpeedKmh":7.5}]},
    {"day":4,"environment":"outdoor","type":"progressive_long_run","title":"Longão Específico com Fechamento Forte","blocks":[{"segment":"easy_part","distanceKm":5,"targetPaceRange":["6:20","6:30"]},{"segment":"race_pace_finish","distanceKm":4,"targetPaceRange":["5:50","5:58"]}]}
  ]},
  {"week":10,"phase":2,"isDeload":false,"workouts":[
    {"day":1,"environment":"treadmill","type":"base_easy","title":"Rodagem Base Leve","inclinePercent":1,"blocks":[{"segment":"main","durationMin":40,"targetSpeedKmh":9.2}]},
    {"day":2,"environment":"treadmill","type":"speed_intervals","title":"Tiros Rápidos","inclinePercent":1,"blocks":[{"segment":"warmup","durationMin":5,"targetSpeedKmh":7.8},{"segment":"intervals","repetitions":6,"workDurationSec":180,"workSpeedKmh":11.8,"restDurationSec":90,"restSpeedKmh":6.5,"restType":"jog"},{"segment":"cooldown","durationMin":5,"targetSpeedKmh":7.5}]},
    {"day":3,"environment":"treadmill","type":"tempo_run","title":"Tempo Run (Ritmo de Prova)","inclinePercent":1,"blocks":[{"segment":"warmup","durationMin":10,"targetSpeedKmh":8.5},{"segment":"tempo","durationMin":25,"targetSpeedKmh":10.2},{"segment":"cooldown","durationMin":5,"targetSpeedKmh":7.5}]},
    {"day":4,"environment":"outdoor","type":"progressive_long_run","title":"Longão Específico 10 km Progressivo","blocks":[{"segment":"easy_part","distanceKm":5,"targetPaceRange":["6:15","6:25"]},{"segment":"race_pace_finish","distanceKm":5,"targetPaceRange":["5:50","5:58"]}]}
  ]},
  {"week":11,"phase":2,"isDeload":true,"workouts":[
    {"day":1,"environment":"treadmill","type":"base_easy","title":"Rodagem Base Leve","inclinePercent":1,"blocks":[{"segment":"main","durationMin":35,"targetSpeedKmh":9}]},
    {"day":2,"environment":"treadmill","type":"speed_intervals","title":"Tiros Rápidos (Polimento)","inclinePercent":1,"blocks":[{"segment":"warmup","durationMin":5,"targetSpeedKmh":7.8},{"segment":"intervals","repetitions":4,"workDurationSec":180,"workSpeedKmh":11.8,"restDurationSec":120,"restSpeedKmh":6.5,"restType":"jog"},{"segment":"cooldown","durationMin":5,"targetSpeedKmh":7.5}]},
    {"day":3,"environment":"treadmill","type":"tempo_run","title":"Tempo Run Curto","inclinePercent":1,"blocks":[{"segment":"warmup","durationMin":10,"targetSpeedKmh":8.5},{"segment":"tempo","durationMin":15,"targetSpeedKmh":10.2},{"segment":"cooldown","durationMin":5,"targetSpeedKmh":7.5}]},
    {"day":4,"environment":"outdoor","type":"progressive_long_run","title":"Longão de Polimento","blocks":[{"segment":"easy_part","distanceKm":4,"targetPaceRange":["6:20","6:30"]},{"segment":"race_pace_finish","distanceKm":3,"targetPaceRange":["5:50","5:58"]}]}
  ]},
  {"week":12,"phase":2,"isDeload":true,"workouts":[
    {"day":1,"environment":"treadmill","type":"taper_easy","title":"Rodagem Leve de Polimento","inclinePercent":1,"blocks":[{"segment":"main","durationMin":30,"targetSpeedKmh":8.8}]},
    {"day":2,"environment":"treadmill","type":"taper_activation","title":"Ativação Rápida Pré-Teste","inclinePercent":1,"blocks":[{"segment":"warmup","durationMin":5,"targetSpeedKmh":7.8},{"segment":"intervals","repetitions":4,"workDurationSec":120,"workSpeedKmh":11.5,"restDurationSec":90,"restSpeedKmh":6.5,"restType":"jog"},{"segment":"cooldown","durationMin":5,"targetSpeedKmh":7.5}]},
    {"day":3,"environment":"treadmill","type":"taper_shakeout","title":"Trote Solto Pré-Teste","inclinePercent":1,"blocks":[{"segment":"main","durationMin":20,"targetSpeedKmh":8.5,"notes":"Realizar 2 a 3 dias antes do teste"}]},
    {"day":4,"environment":"outdoor","type":"time_trial_10k","title":"TESTE FINAL: 10 km Sub-60 na Rua","blocks":[{"segment":"km_1_to_3","distanceKm":3,"targetPaceRange":["5:58","6:02"],"notes":"Largada controlada sem queimar energia"},{"segment":"km_4_to_7","distanceKm":4,"targetPaceRange":["5:52","5:57"],"notes":"Estabilizar ritmo alvo"},{"segment":"km_8_to_10","distanceKm":3,"targetPaceRange":["5:45","5:55"],"notes":"Acelerar o que sobrar para fechar abaixo de 60 min"}]}
  ]}
]};
