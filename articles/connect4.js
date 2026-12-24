/* Connect 4: the five real networks of the game page (c4net.js and its weights, loaded by URL when the first live sheet nears the screen),
   and the drawings made from the raw logs and tournament tables of the forza_quattro folder. Every drawing is an SVG built at the pixel width of its
   box, so labels keep their size; colours come from the page's CSS variables, so a theme change needs no redraw. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id), NF = n => n.toLocaleString("en-GB");
  const R = x => Math.round(x * 10) / 10;
  // Raw numbers from forza_quattro: logs_cnn (ep in thousands, vh = vs_heuristic %, vr = vs_random %, qe in hundreds of games, q = empty-board scores A..G), and both tournament tables (order = rank, wr = overall win rate %, h2h = pairings won, m = row wins of 100 against each column).
  const D = {"ep":[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,91,92,93,94,95,96,97,98,99,100,101,102,103,104,105,106,107,108,109,110,111,112,113,114,115,116,117,118,119,120,121,122,123,124,125,126,127,128,129,130,131,132,133,134,135,136,137,138,139,140,141,142,143,144,145,146,147,148,149,150,151,152,153,154,155,156,157],"vh":[0,0,3,0,0,18,0,0,0,22,8,5,0,0,14,2,13,4,2,0,43,5,6,0,9,17,4,4,0,6,5,0,0,15,6,0,12,24,55,0,18,0,0,4,5,0,8,6,18,5,0,17,6,0,0,7,0,0,12,6,13,2,9,2,0,0,34,0,100,100,100,100,100,100,100,100,100,79,100,91,100,100,100,100,100,100,100,100,85,100,100,100,100,100,100,100,100,58,100,13,67,60,100,100,100,100,100,100,100,69,100,100,100,100,100,98,100,87,85,100,100,100,73,100,100,100,100,100,85,100,100,100,96,5,5,3,9,2,10,8,2,8,28,8,5,10,10,0,0,8,0,0,0,0,5,2,5],"vr":[85,75,86,66,68,59,66,58,79,66,55,68,70,79,78,86,96,81,86,90,89,94,92,93,90,88,90,91,97,85,93,94,91,93,92,94,96,97,90,93,92,85,92,88,87,95,93,92,92,91,93,96,91,97,91,88,89,76,77,76,70,70,76,68,73,73,76,61,66,61,57,56,60,61,60,60,58,59,66,54,58,59,64,59,60,70,73,61,67,58,54,58,60,58,67,51,58,54,57,69,71,63,73,83,80,86,81,80,86,91,87,89,90,84,95,85,87,84,87,90,83,89,90,92,87,88,79,82,90,88,92,93,89,86,87,77,80,77,81,82,84,87,93,82,81,88,83,80,72,85,85,82,85,85,85,78,77],"qe":[1200,1205,1210,1215,1220,1225,1230,1235,1240,1245,1250,1255,1260,1265,1270,1275,1280,1285,1290,1295,1300,1305,1310,1315,1320,1325,1330,1335,1340,1345,1350,1355,1360,1365,1370,1375,1380,1385,1390,1395,1400,1405,1410,1415,1420,1425,1430,1435,1440,1445,1450,1455,1460,1465,1470,1475,1480,1485,1490,1495,1500,1505,1510,1515,1520,1525,1530,1535,1540,1545,1550,1555,1560,1565,1570,1575],"q":[[14.0,13.9,14.6,12.3,14.0,14.3,13.9],[14.0,13.7,14.3,12.5,13.5,14.2,13.8],[14.1,13.6,14.2,12.4,13.4,14.2,14.1],[13.9,13.3,13.8,12.0,13.3,14.0,13.9],[13.9,13.5,14.2,11.5,13.8,14.2,13.9],[13.5,13.1,13.8,12.4,14.2,13.6,13.5],[13.9,13.3,13.8,12.6,13.7,13.9,13.9],[14.4,13.8,14.3,12.9,14.7,14.5,14.3],[14.2,13.6,14.2,12.4,14.1,14.3,14.1],[14.5,14.0,14.5,12.3,13.9,14.7,14.5],[14.0,13.5,14.2,12.8,14.1,14.3,14.0],[13.8,13.0,13.5,12.8,13.4,13.8,13.7],[14.1,13.7,14.6,12.2,13.6,14.5,14.2],[13.8,13.5,14.0,12.8,13.8,14.0,13.8],[14.1,13.9,14.3,12.7,14.6,14.4,14.0],[13.8,13.7,14.0,12.4,14.3,14.0,13.8],[13.7,13.5,13.6,12.5,13.9,13.8,13.6],[13.6,13.5,13.5,11.9,13.6,13.6,13.5],[13.6,13.2,13.3,12.1,12.8,13.4,13.5],[13.3,13.3,13.4,12.8,13.5,13.3,13.3],[13.7,13.9,13.8,12.3,13.9,13.8,13.7],[13.6,13.7,13.6,12.2,13.7,13.7,13.6],[13.7,13.7,14.0,11.9,13.7,14.0,13.8],[14.1,14.0,14.3,11.6,14.3,14.6,14.2],[13.7,13.5,13.6,12.7,13.9,13.8,13.7],[13.5,13.6,13.4,12.6,13.5,13.5,13.5],[13.8,13.5,13.6,13.2,14.0,13.8,13.7],[14.1,14.0,14.3,12.8,14.1,14.2,14.0],[13.8,13.7,13.8,12.2,14.1,14.0,13.7],[16.0,15.8,16.4,14.8,16.4,16.2,15.9],[16.8,16.3,17.0,14.1,17.5,17.1,16.7],[20.2,19.8,20.4,15.6,21.7,20.7,20.0],[25.6,20.6,24.5,12.8,25.2,26.0,25.6],[38.4,22.5,37.8,13.2,37.8,36.3,37.3],[65.3,33.8,65.4,16.5,65.8,58.0,62.8],[66.1,35.1,66.0,14.2,66.2,64.5,65.5],[68.6,46.6,68.1,15.1,68.0,67.7,68.0],[67.2,48.9,67.6,14.2,66.4,65.9,66.7],[65.1,52.3,65.9,11.7,66.0,66.8,65.0],[67.7,53.2,68.9,10.6,69.0,67.7,67.4],[65.9,55.0,68.8,11.0,69.1,65.9,66.7],[65.6,57.2,66.6,10.5,65.7,66.4,65.9],[65.3,54.0,65.1,11.6,65.1,65.6,65.7],[65.2,52.3,67.4,11.0,67.3,65.5,66.6],[64.5,51.5,68.9,9.8,70.3,64.2,64.9],[69.5,55.6,72.1,10.0,71.4,69.2,69.3],[69.7,56.7,70.9,9.7,69.9,69.6,69.1],[68.2,55.9,69.4,11.5,69.1,68.4,67.5],[66.0,57.6,66.7,10.8,65.8,66.6,65.1],[67.0,63.0,67.0,10.1,67.4,67.2,65.1],[69.2,62.3,69.0,9.9,70.4,67.7,68.1],[64.8,59.9,65.2,9.7,65.5,64.3,64.1],[62.4,63.0,62.3,10.8,62.8,63.5,61.6],[65.3,66.3,66.2,10.9,66.5,65.9,64.2],[66.9,64.0,68.4,9.9,68.5,67.2,65.3],[66.5,64.7,67.1,9.8,67.7,66.2,66.6],[67.8,64.1,68.8,9.8,70.2,65.4,68.9],[67.1,66.5,65.6,8.9,68.9,64.5,66.6],[68.2,67.7,67.3,9.7,69.0,65.4,67.4],[66.5,66.6,66.9,9.7,67.2,63.6,65.7],[68.3,72.4,71.9,11.2,72.8,65.6,68.0],[70.4,72.1,71.2,10.4,72.0,68.9,69.1],[64.0,66.8,66.4,10.6,67.1,65.6,63.5],[66.0,66.3,66.0,10.8,65.7,65.5,65.0],[68.7,70.0,68.1,9.8,69.4,67.7,67.7],[67.9,67.8,68.8,10.1,68.4,66.5,65.1],[66.6,65.7,67.7,9.4,66.7,63.0,62.8],[67.3,68.2,67.6,10.4,67.3,66.3,63.1],[69.6,66.5,69.4,9.5,69.4,66.3,68.9],[65.2,69.3,67.1,9.6,64.9,65.7,65.9],[67.8,66.3,71.0,9.9,69.7,65.4,67.0],[66.6,65.6,66.5,10.6,67.3,65.8,67.1],[67.2,64.0,70.0,7.8,69.7,65.9,68.9],[68.5,65.4,69.4,8.5,68.8,67.7,71.0],[66.8,65.6,70.5,6.2,69.5,65.2,70.4],[65.7,62.6,69.1,6.7,70.2,62.8,69.6]],"A":{"order":["Custom-Ensemble-Top5Models-q","Custom-Ensemble-Top4Models-q","Custom-Ensemble-Top4Models-con","Custom-Ensemble-Top5Models-con","Custom-Ensemble-Top4ModelsEq-q","Custom-Ensemble-Top5ModelsEq-q","Custom-Ensemble-Top4ModelsRandSel-q","Custom-Ensemble-Top5ModelsRnd-con","Custom-Ensemble-Top5ModelsEq-con","Custom-Ensemble-Top4ModelsRnd-con","Custom-Ensemble-Top5ModelsRnd-q","Custom-Ensemble-Top5ModelsEq-wei","Custom-Ensemble-Top4ModelsEq-con","Custom-Ensemble-Top4ModelsRnd-q","Custom-Ensemble-Top4ModelsRandSel-con","Custom-Ensemble-Top5ModelsRnd-wei","Custom-Ensemble-Top5Models-wei","Custom-Ensemble-Top4ModelsRnd-wei","Custom-Ensemble-Top4ModelsEq-wei","Custom-Ensemble-Top5ModelsRandSel-wei","Custom-Ensemble-Top5ModelsRandSel-q","Custom-Ensemble-Top4ModelsRandSel-wei","Custom-Ensemble-Top4Models-wei","Custom-Ensemble-Top5ModelsRandSel-con","M1-CNN-700k","M1-CNN-650k","M1-CNN-500k","M1-CNN-550k","M1-CNN-450k","M1-CNN-600k","M1-CNN-400k","M1-CNN-350k","M1-CNN-100k","M1-CNN-300k","Heuristic","Random"],"wr":[63.4,61.6,61.5,61.8,60.0,59.6,58.9,58.5,58.6,58.1,59.1,59.5,57.7,57.7,56.7,56.8,55.5,54.2,54.3,53.4,52.0,51.7,51.7,48.8,44.4,43.4,43.2,41.7,41.4,38.9,34.6,29.2,29.1,23.0,29.1,3.1],"h2h":[30,30,28,27,27,24,24,24,23,23,22,21,22,22,21,18,18,18,17,15,15,15,15,12,12,9,9,9,8,7,7,3,4,2,1,0],"m":[[50,47,43,51,55,49,64,57,44,60,53,55,49,66,62,64,57,54,54,60,68,61,55,65,65,79,76,69,74,82,81,79,84,84,56,98],[43,50,44,51,44,53,51,62,59,53,61,55,63,58,50,53,54,59,62,53,75,64,66,64,69,49,65,63,56,62,73,88,81,82,73,99],[52,44,50,51,51,50,43,58,51,46,56,50,49,46,62,57,57,54,60,68,66,72,71,64,76,57,58,64,52,66,70,90,87,84,70,100],[47,39,45,50,51,56,60,47,52,54,52,50,56,52,72,45,60,58,59,67,59,48,49,55,66,83,71,67,77,80,82,81,85,82,57,98],[57,41,44,49,50,46,41,52,53,48,46,56,57,51,53,35,57,59,52,54,53,68,64,66,78,65,59,66,63,65,79,86,91,84,64,98],[43,37,47,40,50,50,59,60,53,40,49,43,49,35,57,43,62,57,59,55,54,57,59,62,64,71,78,70,72,79,84,85,82,77,56,99],[31,43,54,33,50,37,50,35,35,53,40,44,64,55,50,59,55,57,48,60,58,63,58,61,64,89,78,66,69,84,85,77,60,87,65,96],[48,35,41,49,43,42,53,50,55,35,42,57,49,39,52,59,52,59,61,57,55,42,59,59,67,68,60,73,64,80,82,85,81,88,58,99],[54,38,44,43,46,48,54,41,50,41,47,46,45,46,55,54,58,54,56,54,61,56,46,56,68,71,72,69,64,86,85,84,82,75,52,100],[38,37,51,40,47,57,38,58,48,50,52,58,37,50,39,41,48,58,53,57,48,63,61,63,81,56,71,77,56,57,77,87,84,86,61,97],[45,40,33,46,44,46,64,56,50,46,50,47,43,48,51,65,45,55,59,56,59,38,57,55,72,77,67,77,68,80,84,78,84,83,51,99],[44,46,49,46,45,56,46,36,51,50,51,50,41,46,54,48,46,59,49,49,53,58,60,63,71,75,79,77,77,68,82,79,81,84,65,100],[41,54,48,43,40,44,36,49,45,49,45,54,50,45,47,45,65,51,53,55,60,57,64,55,72,57,56,68,70,64,73,89,83,78,64,100],[38,43,44,46,54,42,41,64,46,50,57,36,42,50,46,45,54,51,53,50,65,69,52,56,80,54,60,73,62,63,72,86,75,92,60,97],[36,45,31,26,47,39,48,41,41,52,43,48,46,50,50,54,53,52,54,40,55,56,57,65,75,81,73,60,79,73,78,76,62,87,62,99],[31,41,41,48,50,43,48,44,47,44,36,55,56,56,47,50,39,44,49,38,67,52,45,64,65,67,70,81,82,60,75,70,80,81,75,96],[35,42,43,37,37,43,42,33,37,40,45,49,49,45,47,50,50,61,56,49,52,54,51,57,70,65,58,64,70,68,81,76,80,90,67,98],[40,39,42,41,37,40,38,47,45,39,45,49,51,47,37,52,31,50,51,55,34,51,52,46,53,54,63,70,78,79,80,81,82,87,62,98],[51,41,32,48,46,44,47,37,41,43,39,47,43,45,37,56,39,51,50,51,57,47,54,41,60,48,61,73,72,70,75,80,82,84,59,98],[40,44,35,37,42,44,37,42,43,41,40,47,43,38,53,50,45,29,49,50,53,56,48,53,67,64,61,49,78,68,70,70,84,81,70,98],[27,24,33,42,43,38,40,41,39,40,34,38,47,37,43,43,39,72,49,37,50,43,53,62,57,72,64,81,58,69,64,73,83,81,57,96],[42,31,27,39,26,41,38,57,51,35,46,39,34,32,43,47,39,48,45,42,46,50,42,54,58,63,66,67,69,75,77,75,77,80,63,95],[40,32,26,51,25,36,42,38,43,34,46,48,35,48,39,53,45,43,44,47,48,42,50,52,59,56,60,70,72,68,67,70,86,86,63,97],[39,35,45,41,27,42,42,41,43,45,44,40,47,32,45,33,40,62,57,42,33,45,43,50,48,51,50,54,52,61,62,60,71,81,62,94],[33,23,22,37,22,29,36,32,37,20,32,35,27,23,27,38,34,46,33,31,44,46,37,58,50,57,57,53,55,56,58,61,81,78,99,98],[27,37,45,22,32,29,11,28,28,45,32,30,41,49,18,39,35,48,35,38,39,43,42,51,44,50,54,35,55,42,58,61,60,77,94,96],[23,32,35,24,42,21,21,28,26,29,39,25,39,40,33,34,32,43,32,48,41,32,49,56,43,46,50,53,52,49,53,60,64,77,96,96],[26,37,43,22,32,33,44,31,16,23,25,21,32,32,42,22,27,29,27,55,23,37,29,46,45,68,49,50,41,64,60,71,55,63,96,94],[26,38,41,27,35,27,41,28,30,40,30,22,30,40,30,22,21,19,25,22,41,36,29,48,61,42,47,57,50,43,63,68,64,61,98,96],[17,35,33,17,33,17,20,16,13,41,20,25,46,36,22,40,30,31,26,31,29,23,36,43,43,63,52,45,58,50,44,49,61,75,98,95],[19,25,29,21,23,15,24,11,14,18,19,22,27,27,20,22,20,22,22,33,29,23,22,36,53,46,45,41,37,56,50,72,51,78,95,94],[20,11,10,18,14,14,24,11,12,17,24,19,20,17,19,29,29,18,24,14,23,24,28,33,38,40,41,29,32,50,27,50,46,74,87,87],[21,13,7,16,12,16,33,19,28,15,16,19,15,24,36,19,13,23,16,9,17,22,15,23,18,37,40,42,36,39,46,53,50,70,98,91],[15,8,17,18,14,17,14,16,22,13,18,14,16,6,12,14,14,15,14,16,23,12,17,23,28,20,29,39,38,24,24,24,23,50,98,91],[42,26,35,48,35,43,34,39,43,39,42,36,35,41,30,25,32,38,35,29,43,36,38,37,1,5,4,3,2,1,5,13,6,2,50,95],[2,1,3,1,1,1,1,1,2,3,3,1,0,1,1,2,1,2,4,2,4,3,3,5,2,1,3,6,2,1,6,12,16,9,4,50]]},"B":{"order":["Custom-Ensemble-Top4ModelsRnd-q","Custom-Ensemble-Top4ModelsRnd-con","Custom-Ensemble-Top4Models-con","Custom-Ensemble-Top5Models-q","Custom-Ensemble-Top4Models-q","Custom-Ensemble-Top4ModelsEq-q","Custom-Ensemble-Top5Models-con","Custom-Ensemble-Top5ModelsEq-con","Custom-Ensemble-Top4ModelsEq-con","Custom-Ensemble-Top5ModelsRnd-con","Custom-Ensemble-Top5ModelsEq-q","Custom-Ensemble-Top5ModelsRnd-q","Custom-Ensemble-Top4ModelsRandSel-con","Custom-Ensemble-Top5ModelsRandSel-con","Custom-Ensemble-Top4ModelsRandSel-q","Custom-Ensemble-Top5ModelsRandSel-q","Custom-Ensemble-Top4ModelsRnd-wei","Custom-Ensemble-Top5ModelsEq-wei","Custom-Ensemble-Top5Models-wei","Custom-Ensemble-Top5ModelsRnd-wei","Custom-Ensemble-Top4ModelsEq-wei","Custom-Ensemble-Top5ModelsRandSel-wei","Custom-Ensemble-Top4ModelsRandSel-wei","M1-CNN-950k","Custom-Ensemble-Top4Models-wei","M1-CNN-700k","M1-CNN-900k","M1-CNN-750k","M1-CNN-850k","M1-CNN-1M","M1-CNN-650k","M1-CNN-800k","M1-CNN-600k","Heuristic","M1-CNN-200k","Random"],"wr":[64.1,62.3,62.3,61.1,62.1,62.0,59.9,58.6,60.7,58.1,59.7,56.6,56.5,57.6,57.0,56.4,54.9,55.1,52.7,51.3,50.0,51.4,48.1,43.8,46.5,40.2,42.6,43.2,41.3,42.0,37.4,36.8,34.6,26.7,11.9,2.0],"h2h":[32,30,30,27,26,26,27,27,24,25,23,22,21,19,19,18,18,17,17,15,15,14,13,14,11,11,9,7,7,6,5,4,6,2,1,0],"m":[[50,49,43,59,52,53,53,54,48,53,54,58,59,59,57,54,58,53,68,67,64,67,67,85,69,70,68,76,62,80,75,87,68,65,92,99],[46,50,55,57,54,45,57,55,55,46,52,60,58,48,55,37,63,60,60,63,66,56,58,82,59,70,74,62,63,79,76,76,71,69,94,98],[51,38,50,53,48,62,45,54,58,52,52,58,51,44,52,50,59,68,58,63,67,57,60,80,62,74,75,67,62,72,77,72,80,67,94,98],[47,49,50,50,44,39,51,48,52,62,52,52,54,49,58,62,60,62,60,62,68,56,63,55,62,80,73,60,57,50,73,82,75,72,99,99],[43,42,44,56,50,45,48,52,40,50,50,50,56,52,64,62,62,65,72,69,61,60,66,72,64,74,65,69,66,67,81,68,78,68,95,99],[45,39,36,43,52,50,48,50,36,49,54,56,56,58,47,65,62,72,63,69,70,61,52,81,55,64,77,60,71,79,86,80,71,73,91,98],[45,40,54,48,50,44,50,50,53,60,52,52,43,53,56,59,53,57,61,71,58,55,52,47,63,77,65,67,62,62,63,86,77,67,95,100],[47,46,52,51,45,46,38,50,52,57,41,50,55,52,53,52,51,50,57,64,57,56,59,53,54,76,69,66,58,55,74,83,70,67,96,99],[51,47,43,46,50,58,55,46,50,42,52,45,52,43,50,45,63,65,58,63,54,61,47,84,60,64,70,65,68,82,81,77,79,65,94,99],[41,54,46,30,48,59,37,47,55,50,44,32,43,51,40,61,52,61,63,64,67,59,54,53,66,77,67,63,55,54,68,83,82,63,95,99],[47,49,53,49,42,46,47,52,43,51,50,49,39,57,48,57,57,50,65,60,67,60,68,46,62,74,71,65,56,62,72,89,76,68,95,99],[39,34,37,37,44,45,49,46,52,60,41,50,52,45,39,61,55,52,52,63,65,62,50,39,72,75,65,67,56,53,63,82,72,65,94,99],[29,40,45,46,42,39,43,44,48,61,44,29,50,54,43,54,51,42,38,53,52,57,60,78,57,81,65,72,81,74,63,69,74,64,90,97],[38,50,52,40,41,43,40,44,46,40,41,52,41,50,41,46,46,50,55,56,51,54,68,36,74,85,76,68,81,76,60,79,74,77,96,100],[42,45,30,42,30,49,40,47,45,51,39,46,55,57,50,43,42,47,48,53,45,61,55,78,58,89,76,70,84,66,62,65,79,68,90,97],[38,44,42,34,35,44,36,41,51,33,37,35,43,49,53,50,48,45,48,57,57,57,68,47,77,85,77,67,77,59,63,80,77,74,97,99],[37,31,38,38,48,37,44,39,33,40,40,44,44,44,58,44,50,45,56,62,53,55,62,82,49,73,61,63,56,72,72,59,78,76,91,98],[38,46,42,40,34,37,40,50,43,42,36,41,58,48,54,50,44,50,48,50,47,59,59,67,60,64,71,58,70,63,76,56,77,69,94,98],[30,33,42,40,30,33,37,32,38,30,36,43,59,43,45,45,44,52,50,56,58,60,46,74,51,67,63,50,71,55,68,60,81,79,94,99],[41,30,35,37,28,32,29,36,36,32,38,33,40,40,48,46,50,45,42,50,51,50,65,74,53,53,63,64,72,63,68,64,78,69,92,97],[30,32,28,30,37,27,40,38,37,34,32,42,51,45,59,36,37,45,53,47,50,43,47,63,51,49,62,57,77,59,67,61,79,66,91,97],[34,47,42,41,36,33,40,42,42,38,39,35,37,45,30,46,33,40,50,46,38,50,51,67,55,59,59,68,67,69,72,57,79,68,96,99],[21,39,38,34,32,38,32,32,52,45,35,37,33,31,42,28,27,41,42,41,52,44,50,81,52,46,50,57,68,53,78,51,76,66,92,98],[10,24,24,42,18,18,47,42,20,54,40,59,21,63,31,46,22,32,23,24,21,15,26,50,51,62,48,56,63,54,61,69,71,98,82,96],[25,31,34,35,43,34,44,40,30,31,37,31,36,33,40,28,44,43,39,36,51,36,39,62,50,48,52,55,68,54,72,50,66,68,93,100],[27,21,25,21,26,29,27,23,36,17,28,20,18,5,10,19,41,39,32,46,54,40,49,37,52,50,55,60,46,58,57,56,56,99,80,98],[22,22,17,35,33,23,32,23,25,38,29,36,36,31,23,36,40,48,36,34,30,28,55,50,47,54,50,44,53,62,52,46,70,92,91,98],[33,37,40,36,28,37,38,38,32,29,36,32,25,28,23,31,35,38,42,41,32,41,40,44,45,42,53,50,43,51,47,60,64,98,79,93],[37,32,40,42,32,26,37,41,32,45,32,43,15,19,17,19,42,27,34,26,26,32,34,37,35,57,48,56,50,42,65,60,39,99,79,97],[15,18,27,42,36,27,35,42,31,44,38,43,26,25,28,31,31,31,42,35,41,28,46,47,42,41,35,48,45,50,55,55,62,99,81,99],[23,21,11,32,22,17,31,31,23,37,27,36,33,39,35,35,31,24,19,24,28,28,21,37,24,44,50,52,35,47,50,72,42,94,88,96],[28,25,27,16,31,21,15,22,27,13,15,17,29,27,36,28,53,43,33,44,38,37,43,24,43,43,45,37,38,40,28,50,48,96,82,97],[35,32,24,25,22,29,17,21,25,17,24,28,21,25,19,24,22,21,18,28,24,20,23,26,29,43,29,35,65,41,63,61,50,98,81,95],[38,34,34,36,34,27,33,28,34,32,27,40,32,24,42,24,21,28,19,30,32,29,32,5,31,1,8,2,2,5,5,7,1,50,63,95],[8,6,6,6,7,3,3,3,9,9,4,5,8,6,9,4,7,2,6,2,8,3,8,15,9,16,8,26,20,20,12,17,13,37,50,90],[1,0,0,1,2,1,1,1,0,1,1,1,1,1,2,2,5,0,4,2,1,0,0,1,1,2,2,2,5,3,1,5,1,4,14,50]]}};
  const NETS = ["750k", "700k", "650k", "600k", "550k"], WEIGHTS = [0.3, 0.2, 0.2, 0.15, 0.15], COLS = "ABCDEFG";

  // ---------------------------------------------------------------- a box that redraws its SVG when its width changes
  function mount(el, draw) {
    let w = 0;
    const go = force => { const nw = Math.round(el.clientWidth); if (!nw || (!force && Math.abs(nw - w) < 2)) return; w = nw; el.innerHTML = draw(nw); };
    new ResizeObserver(() => go(false)).observe(el); go(true);
    return () => go(true);
  }
  const svg = (w, h, inner, extra = "") => `<svg viewBox="0 0 ${R(w)} ${R(h)}" width="${R(w)}" height="${R(h)}" xmlns="http://www.w3.org/2000/svg" ${extra}>${inner}</svg>`;
  const T = (x, y, s, o = {}) => `<text x="${R(x)}" y="${R(y)}"${o.a ? ` text-anchor="${o.a}"` : ""}${o.c ? ` class="${o.c}"` : ""}${o.f ? ` font-size="${o.f}"` : ""}>${s}</text>`;
  const L = (x1, y1, x2, y2, c = "ln th") => `<line class="${c}" x1="${R(x1)}" y1="${R(y1)}" x2="${R(x2)}" y2="${R(y2)}"/>`;
  const PATTERNS = `<defs><pattern id="c4-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="var(--ink)" stroke-width="1.4" stroke-opacity=".5"/></pattern><pattern id="c4-stip" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r="1.15" fill="var(--ink)"/></pattern><pattern id="c4-dense" width="3" height="3" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1.05" fill="var(--ink)"/></pattern><pattern id="c4-bod" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="4.5" r="2" fill="var(--ink)" fill-opacity=".85"/></pattern></defs>`;
  // text width in a 14px mono font, to keep labels inside the box
  const tw = (s, f = 14) => s.length * f * 0.6;

  // ---------------------------------------------------------------- loading the real networks, once, when a live sheet comes near
  let netP = null;
  function loadNet() {
    if (netP) return netP;
    const base = $("live").dataset.base;
    netP = new Promise((ok, no) => { const s = document.createElement("script"); s.src = base + "c4net.js"; s.onload = ok; s.onerror = () => no(new Error("c4net.js")); document.head.appendChild(s); })
      .then(() => window.C4Net.load(base));
    return netP;
  }
  const near = (el, fn) => new IntersectionObserver((es, io) => { if (es.some(e => e.isIntersecting)) { io.disconnect(); fn(); } }, { rootMargin: "300px 0px" }).observe(el);

  // ================================================================ sheet 1: a position, five opinions, one answer
  const ROWS = 6, NC = 7;
  const mkBoard = moves => { const b = Array.from({ length: ROWS }, () => Array(NC).fill(0)); let p = 1, last = null; for (const c of moves) { for (let r = ROWS - 1; r >= 0; r--) if (!b[r][c]) { b[r][c] = p; last = [r, c]; break; } p = 3 - p; } return { b, last }; };
  function fourAt(b, r, c) {
    const p = b[r][c];
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const cells = [[r, c]];
      for (const s of [1, -1]) { let y = r + dr * s, x = c + dc * s; while (y >= 0 && y < ROWS && x >= 0 && x < NC && b[y][x] === p) { cells.push([y, x]); y += dr * s; x += dc * s; } }
      if (cells.length >= 4) return cells;
    }
    return null;
  }
  const wouldWin = (b, c, p) => { for (let r = ROWS - 1; r >= 0; r--) if (!b[r][c]) { b[r][c] = p; const w = !!fourAt(b, r, c); b[r][c] = 0; return w; } return false; };
  const live = { moves: [4, 0, 3, 5], net: null, th: null, win: null };
  function evaluate() {
    const { b, last } = mkBoard(live.moves), me = live.moves.length % 2 ? 2 : 1, legal = [...Array(NC).keys()].filter(c => b[0][c] === 0);
    live.win = last ? fourAt(b, last[0], last[1]) : null; live.b = b; live.last = last; live.me = me; live.legal = legal; live.th = null;
    if (live.net && !live.win && legal.length) {
      const th = live.net.think(b, me), arg = v => legal.reduce((x, c) => (v[c] > v[x] ? c : x), legal[0]);
      th.best = arg(th.q); th.picks = th.each.map(arg);
      th.norm = th.each.map(e => { const v = legal.map(c => e[c]), lo = Math.min(...v), hi = Math.max(...v); return e.map(x => (hi - lo < 1e-9 ? 0.5 : (x - lo) / (hi - lo))); });
      live.th = th;
    }
  }
  function sayBoard() {
    const el = $("c-say"), side = live.me === 1 ? "Solid discs" : "Stippled discs";
    if (!live.net) { el.textContent = live.err || "Loading the five networks."; return; }
    if (live.win) { el.textContent = `Four in a row for the ${live.moves.length % 2 ? "solid" : "stippled"} discs. Undo a move to try another.`; return; }
    if (!live.legal.length) { el.textContent = "The board is full: a draw."; return; }
    const th = live.th, same = th.picks.map((c, i) => (c === th.best ? NETS[i] : null)).filter(Boolean), others = [...new Set(th.picks.filter(c => c !== th.best))].map(c => COLS[c]), orList = l => l.length > 1 ? `${l.slice(0, -1).join(", ")} or ${l[l.length - 1]}` : l[0];
    const wcols = live.legal.filter(c => wouldWin(live.b, c, live.me)), pk = th.picks.filter(c => wcols.includes(c)).length;
    let t = `${side} to move. The team plays column ${COLS[th.best]}. `;
    t += same.length === 5 ? "All five agree." : same.length === 0 ? `None of the five would pick it alone; they would play ${orList(others)}.` : `${same.length} of the 5 would pick it alone (${same.join(", ")}); the others would play ${orList(others)}.`;
    if (wcols.length && !wcols.includes(th.best)) t += ` ${side} can win in ${orList(wcols.map(c => COLS[c]))}, but ${pk === 0 ? "none of the five takes" : pk + " of the 5 take"} it.`;
    el.textContent = t;
  }
  function drawBoard(w) {
    const mobile = w < 640, pad = mobile ? 10 : 18, cell = Math.min(mobile ? 80 : 88, Math.max(52, (window.innerHeight - 300) / 8.3), (w - 2 * pad) / NC), BW = cell * NC + 2 * pad, BH0 = cell * ROWS + 2 * pad;
    const barsH = cell * (mobile ? 2.2 : 1.8), gap = mobile ? 40 : 40, top = barsH + gap, legsH = cell * 0.5, H = top + BH0 + legsH + 8;
    const th = live.th, cx = c => pad + c * cell, inner = cell - (mobile ? 8 : 12);
    let back = "", bars = "", board = "", front = "", hit = "";
    // lanes: one per network, as wide as its weight
    if (th) {
      const lw = WEIGHTS.map(x => (inner - 8) * x), x0 = WEIGHTS.map((_, i) => lw.slice(0, i).reduce((s, v) => s + v, 0) + i * 2);
      for (const c of live.legal) for (let i = 0; i < 5; i++) {
        const hh = Math.max(5, barsH * (0.03 + 0.97 * th.norm[i][c])), x = cx(c) + (cell - inner) / 2 + x0[i], own = th.picks[i] === c;
        bars += `<rect x="${R(x)}" y="${R(barsH - hh)}" width="${R(lw[i])}" height="${R(hh)}" fill="${own ? "var(--ink)" : "url(#c4-hatch)"}" stroke="var(--ink)" stroke-width="1.2"/>`;
      }
      const fx = cx(th.best) - 5, fw = cell + 10;
      back = `<rect class="sp" x="${R(fx)}" y="3" width="${R(fw)}" height="${R(top + BH0 + 36 - 3)}"/>`;
      front = `<g clip-path="url(#c4-cut)"><rect class="sp" x="${R(fx)}" y="3" width="${R(fw)}" height="${R(top + BH0 + 36 - 3)}"/></g><clipPath id="c4-cut"><rect x="0" y="${R(top + BH0 * 0.5)}" width="${R(w)}" height="${R(H)}"/></clipPath>`;
    }
    for (let c = 0; c < NC; c++) bars += T(cx(c) + cell / 2, barsH + 28, COLS[c], { a: "middle", c: th && th.best === c ? "hot" : "" });
    // the board: hatched body, holes in the ground colour, discs
    board += `<rect x="0" y="${R(top)}" width="${R(BW)}" height="${R(BH0)}" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/><rect x="0" y="${R(top)}" width="${R(BW)}" height="${R(BH0)}" fill="url(#c4-bod)"/>`;
    for (const lx of [BW * 0.08, BW * 0.92 - cell * 0.42]) board += `<path d="M${R(lx)} ${R(top + BH0)} l${R(cell * 0.42)} 0 l${R(cell * 0.14)} ${R(legsH)} l${R(-cell * 0.7)} 0 z" fill="var(--bg)" stroke="var(--ink)" stroke-width="2"/>`;
    const wins = new Set((live.win || []).map(([r, c]) => r + "," + c));
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < NC; c++) {
      const x = cx(c) + cell / 2, y = top + pad + r * cell + cell / 2, v = live.b[r][c], hot = wins.has(r + "," + c), isLast = live.last && live.last[0] === r && live.last[1] === c;
      board += `<circle cx="${R(x)}" cy="${R(y)}" r="${R(cell * 0.4)}" fill="var(--bg)" stroke="var(--ink)" stroke-width="1.6"/>`;
      if (v === 1) board += `<circle cx="${R(x)}" cy="${R(y)}" r="${R(cell * 0.35)}" fill="var(--ink)"/><circle cx="${R(x)}" cy="${R(y)}" r="${R(cell * 0.24)}" fill="none" stroke="var(--bg)" stroke-width="1.5"/>`;
      if (v === 2) { const R0 = cell * 0.35, bx = x - R0 * 0.3, by = y - R0 * 0.3, k = `k${r}${c}`; board += `<clipPath id="${k}"><circle cx="${R(x)}" cy="${R(y)}" r="${R(R0)}"/></clipPath><circle cx="${R(x)}" cy="${R(y)}" r="${R(R0)}" fill="var(--bg)"/><circle cx="${R(x)}" cy="${R(y)}" r="${R(R0)}" fill="url(#c4-stip)"/><path clip-path="url(#${k})" fill-rule="evenodd" fill="url(#c4-dense)" d="M${R(x - R0)} ${R(y)}a${R(R0)} ${R(R0)} 0 1 0 ${R(2 * R0)} 0a${R(R0)} ${R(R0)} 0 1 0 ${R(-2 * R0)} 0M${R(bx - R0)} ${R(by)}a${R(R0)} ${R(R0)} 0 1 0 ${R(2 * R0)} 0a${R(R0)} ${R(R0)} 0 1 0 ${R(-2 * R0)} 0"/><circle cx="${R(x)}" cy="${R(y)}" r="${R(R0)}" fill="none" stroke="var(--ink)" stroke-width="2.4"/>`; }
      if (hot) board += `<circle cx="${R(x)}" cy="${R(y)}" r="${R(cell * 0.45)}" fill="none" stroke="var(--ink)" stroke-width="4"/>`;
      else if (isLast) board += `<circle cx="${R(x)}" cy="${R(y)}" r="${R(cell * 0.45)}" class="cur"/>`;
    }
    for (let c = 0; c < NC; c++) if (live.legal.includes(c) && !live.win) hit += `<rect fill="transparent" data-c="${c}" x="${R(cx(c))}" y="0" width="${R(cell)}" height="${R(top + BH0)}"/>`;
    const label = th ? `The board with ${live.moves.length} discs. Above each column five bars, one per network, show its score. The team picks column ${COLS[th.best]}.` : "The board.";
    return svg(w, H, PATTERNS + back + bars + board + front + hit, `role="img" aria-label="${label}"`);
  }
  function initLive() {
    evaluate();
    const mountEl = $("c-board"), redraw = mount(mountEl, drawBoard), btns = [...document.querySelectorAll("#live .ctl [data-c]")];
    const refresh = () => {
      evaluate(); redraw(); sayBoard();
      btns.forEach(b => { b.disabled = !live.net || !live.legal.includes(+b.dataset.c) || !!live.win; });
      $("c-undo").disabled = !live.moves.length;
    };
    const drop = c => { if (!live.net || live.win || !live.legal.includes(c)) return; live.moves.push(c); refresh(); };
    mountEl.addEventListener("click", e => { const t = e.target.closest("[data-c]"); if (t) drop(+t.dataset.c); });
    btns.forEach(b => b.addEventListener("click", () => drop(+b.dataset.c)));
    $("c-undo").addEventListener("click", () => { live.moves.pop(); refresh(); });
    $("c-clear").addEventListener("click", () => { live.moves = []; refresh(); });
    $("c-three").addEventListener("click", () => { live.moves = [0, 1, 0, 1, 0, 1]; refresh(); });
    let liveOn = false; new IntersectionObserver(es => { liveOn = es.some(e => e.isIntersecting); }, { threshold: 0.2 }).observe($("live"));
    // keys work with focus anywhere (buttons included) while the sheet is on screen, but never while typing in a field
    document.addEventListener("keydown", e => {
      if (!liveOn || e.ctrlKey || e.metaKey || e.altKey || e.target.closest("input, textarea, select, [contenteditable]")) return;
      if (/^[1-7]$/.test(e.key)) drop(+e.key - 1); else if (e.key === "Backspace" && live.moves.length) { e.preventDefault(); live.moves.pop(); refresh(); }
    });
    refresh();
    near($("live"), () => loadNet().then(n => { live.net = n; refresh(); }, () => { live.err = "The networks could not be loaded here (they need the page served over http)."; sayBoard(); }));
  }

  // ================================================================ sheet 3: the curve of the first small network
  const lab = (x, y, s, w, o = {}) => { let a = o.a || "start"; const W = tw(s); if (a === "start" && x + W > w - 6) a = "end"; if (a === "end" && x - W < 4) a = "start"; return T(x, y, s, { a, c: o.c }); };
  function drawCurve(w) {
    const mobile = w < 640, H = mobile ? 560 : Math.max(480, Math.min(620, w * 0.4)), l = mobile ? 38 : 52, r = mobile ? 12 : 24, t = mobile ? 78 : 64, b = 46;
    const X = e => l + (e / 157) * (w - l - r), Y = v => t + (1 - v / 100) * (H - t - b), line = (a, o = 0) => a.map((v, i) => `${R(X(D.ep[i + o]))},${R(Y(v))}`).join(" ");
    let s = "";
    for (const v of [0, 50, 100]) s += L(l, Y(v), w - r, Y(v), v === 0 ? "ln" : "ln th dash") + T(l - 8, Y(v), v, { a: "end", f: 14 }).replace("<text", `<text dy=".35em"`);
    for (const e of [0, 50, 100, 150]) s += L(X(e), Y(0), X(e), Y(0) + 6, "ln") + T(X(e), Y(0) + 24, e ? (mobile ? e + "k" : NF(e * 1000)) : "0", { a: e === 0 ? "start" : "middle" });
    s += T(l, mobile ? 16 : t - 38, "wins in 100 check games", { a: "start" });
    s += L(X(50), Y(100), X(50), Y(0), "ln th dash");
    s = PATTERNS + s;
    s += `<polygon fill="url(#c4-stip)" points="${R(X(D.ep[0]))},${R(Y(0))} ${line(D.vh)} ${R(X(D.ep[D.ep.length - 1]))},${R(Y(0))}"/>`;
    s += `<polyline class="grey" points="${line(D.vr)}"/>`;
    const i133 = D.ep.indexOf(133);
    s += `<polyline class="ln" style="stroke-width:2.6" points="${line(D.vh.slice(0, i133 + 1))}"/><polyline class="sp" style="stroke-width:5" points="${line(D.vh.slice(i133), i133)}"/>`;
    if (mobile) {
      // phone: the event years sit on top, the words under the chart, so nothing has to fit between the lines
      s += T(X(50) - 5, t - 36, "50,000", { a: "end", f: 13 }) + T(X(69) + 5, t - 16, "69,000", { a: "start", f: 13 }) + T(X(133.5), t - 36, "133,000", { a: "end", f: 13 });
      s += L(X(50), t - 30, X(50), Y(100), "ln th dash") + L(X(69), t - 10, X(69), t + 2) + L(X(133.5), t - 30, X(133.5), t + 2);
      ["50,000: the rule player replaces", "the random one in training.", "69,000: 100 of 100 against the rule", "player. 133,000: 96. 134,000: 5.", "Heavy line: against the rule player.", "Thin line: against the random player."].forEach((q, k) => { s += T(l, Y(0) + 54 + k * 19, q, { f: 13 }); });
      return svg(w, H + 120, s);
    }
    // labels in the empty bands, leaders end on empty paper next to the line they name
    const yb = v => Y(v);
    s += L(X(12), t - 12, X(12), yb(D.vr[11]) - 6) + lab(X(2), t - 18, "against the random player", w);
    s += L(X(152), yb(42) + 8, X(152), yb(D.vh[151]) - 8) + lab(X(157), yb(42), "against the rule player", w, { a: "end" });
    const m50 = ["game 50,000:", "rule player", "starts"];
    m50.forEach((q, k) => { s += lab(X(50) + 8, yb(56) - 14 + k * 17, q, w); });
    s += L(X(69), yb(100) - 4, X(69), t - 12) + lab(X(69) + 8, t - 18, "69,000: 100 of 100", w, { a: "start" });
    s += L(X(133.5) + 2, yb(66) - 5, X(133.5) + 8, yb(66) - 5) + lab(X(133.5) + 12, yb(66), "133,000: 96 of 100", w, { a: "start" }) + lab(X(133.5) + 12, yb(66) + 18, "134,000: 5 of 100", w, { a: "start" });
    return svg(w, H, s);
  }
  // ================================================================ sheet 4: the scores that ran away
  function drawQ(w) {
    const mobile = w < 520, H = mobile ? 460 : Math.max(520, Math.min(760, w * 0.88)), l = 44, r = mobile ? 12 : 40, t = 30, b = 44, e0 = 1200, e1 = 1575;
    const X = e => l + ((e - e0) / (e1 - e0)) * (w - l - r), Y = v => t + (1 - v / 75) * (H - t - b);
    let s = "";
    for (const v of [0, 15, 30, 45, 60]) s += L(l, Y(v), w - r, Y(v), v === 0 ? "ln" : "ln th dash") + T(l - 8, Y(v), v, { a: "end" }).replace("<text", `<text dy=".35em"`);
    if (!mobile) s += T(w - r - 4, Y(15) - 8, "15: a win in this run", { a: "end" });
    for (const e of [1250, 1350, 1450, 1550]) s += L(X(e), Y(0), X(e), Y(0) + 6, "ln") + T(X(e), Y(0) + 24, NF(e * 100), { a: "middle" });
    s += T(l, t - 14, mobile ? "first-move scores, by column" : "raw score of the first move, by column", {});
    s += L(X(1340), Y(75) , X(1340), Y(0), "ln th dash");
    for (let c = 0; c < 7; c++) if (c !== 3) s += `<polyline class="ln th" style="stroke-opacity:.8" points="${D.qe.map((e, i) => `${R(X(e))},${R(Y(D.q[i][c]))}`).join(" ")}"/>`;
    s += `<polyline class="ln" style="stroke-width:4" points="${D.qe.map((e, i) => `${R(X(e))},${R(Y(D.q[i][3]))}`).join(" ")}"/>`;
    const last = D.q[D.q.length - 1];
    s += lab(X(1340) - 8, Y(70), mobile ? "134,000" : "game 134,000", w, { a: "end" });
    s += (mobile ? "" : lab(X(1575) - 4, Y(76) - 4, "A B C E F G", w, { a: "end" })) + lab(X(1575) - 4, Y(last[3]) - 14, "D", w, { a: "end" });
    return svg(w, H, s);
  }

  // ================================================================ sheet 5: the tournament table
  const short = n => {
    let m = /^M1-CNN-(.+)$/.exec(n); if (m) return `${m[1]} network`;
    if (n === "Random") return "random player"; if (n === "Heuristic") return "rule player";
    m = /Top(\d)Models(Rnd|Eq|RandSel)?-(q|wei|con)$/.exec(n);
    return `${m[1]} nets ${{ undefined: "my w.", Rnd: "random w.", Eq: "equal w.", RandSel: "older mix" }[m[2]]} ${{ q: "avg", wei: "vote", con: "conf." }[m[3]]}`;
  };
  const long = n => {
    let m = /^M1-CNN-(.+)$/.exec(n); if (m) return `the ${m[1]} network on its own`;
    if (n === "Random") return "the random player"; if (n === "Heuristic") return "the rule player";
    m = /Top(\d)Models(Rnd|Eq|RandSel)?-(q|wei|con)$/.exec(n);
    return `a team of ${m[1]} networks with ${{ undefined: "weights I chose", Rnd: "random weights", Eq: "equal weights", RandSel: "some older saves mixed in" }[m[2]]}, combined by ${{ q: "averaging scores", wei: "voting", con: "weighing confidence" }[m[3]]}`;
  };
  const tour = { run: "A", cur: [0, 1] };
  function drawMatrix(w) {
    const d = D[tour.run], n = d.order.length, mobile = w < 700, LW = mobile ? 30 : 246, cell = Math.min(mobile ? 12 : 28, (w - LW - 6) / n), top = 34, H = top + n * cell + 6, x0 = LW;
    const star = d.order.indexOf("Custom-Ensemble-Top5Models-q");
    let s = "";
    s += `<rect class="sp" style="stroke-width:4" x="${mobile ? 2 : 0}" y="${R(top + star * cell - 1)}" width="${R(LW + n * cell + (mobile ? 0 : 4) - (mobile ? 2 : 0))}" height="${R(cell + 2)}"/>`;
    for (let i = 0; i < n; i++) {
      const y = top + i * cell + cell / 2, rank = i + 1;
      if (!mobile) s += T(4, y, rank, { a: "start" }).replace("<text", `<text dy=".35em"`) + T(LW - 10, y, short(d.order[i]), { a: "end", c: i === 0 || i === star ? "hot" : "" }).replace("<text", `<text dy=".35em"`);
      else if (rank === 1 || rank % 5 === 0 || i === star) s += T(LW - 6, y, rank, { a: "end", f: 13 }).replace("<text", `<text dy=".35em"`);
      if (rank === 1 || rank % 5 === 0 || (i === star)) s += T(x0 + i * cell + cell / 2, top - 12, rank, { a: "middle", f: 13 });
      for (let j = 0; j < n; j++) {
        const cx = x0 + j * cell + cell / 2;
        if (i === j) { s += L(cx - cell * .2, y - cell * .2, cx + cell * .2, y + cell * .2, "ln th") + L(cx - cell * .2, y + cell * .2, cx + cell * .2, y - cell * .2, "ln th"); continue; }
        const dv = d.m[i][j] / 50 - 1, r = cell * 0.47 * Math.sqrt(Math.abs(dv));
        if (r > 0.5) s += dv > 0 ? `<circle cx="${R(cx)}" cy="${R(y)}" r="${R(r)}" class="fi"/>` : `<circle cx="${R(cx)}" cy="${R(y)}" r="${R(Math.max(r - 0.7, 0.5))}" class="ln" style="stroke-width:1.4"/>`;
      }
    }
    const [ci, cj] = tour.cur;
    s += `<rect class="cur" x="${R(x0 + cj * cell)}" y="${R(top + ci * cell)}" width="${R(cell)}" height="${R(cell)}"/>`;
    s += `<rect class="hit" id="c-mhit" x="${x0}" y="${top}" width="${R(n * cell)}" height="${R(n * cell)}" fill="transparent" style="cursor:crosshair"/>`;
    return svg(w, H, s, `data-cell="${R(cell)}" data-x0="${x0}" data-top="${top}"`);
  }
  function initMatrix() {
    const el = $("c-matrix"), redraw = mount(el, drawMatrix);
    const say = () => {
      const d = D[tour.run], [i, j] = tour.cur, a = d.order[i], b = d.order[j];
      $("c-mcap").textContent = i === j ? `${i + 1}: ${long(a)}. Overall ${d.wr[i].toFixed(1)}% of its games, ${d.h2h[i]} of 35 pairings won.`.replace(/^(\d+): (.)/, (m, k, c) => `${k}: ${c.toUpperCase()}`)
        : `Row ${i + 1}, ${long(a)}, won ${d.m[i][j]} of 100 games against column ${j + 1}, ${long(b)}. In their other 100 games, column ${j + 1} won ${d.m[j][i]}. Overall the row won ${d.wr[i].toFixed(1)}% of its games.`;
    };
    const pick = e => {
      const sv = el.querySelector("svg"); if (!sv) return; const r = sv.getBoundingClientRect(), k = sv.viewBox.baseVal.width / r.width, cell = +sv.dataset.cell;
      const x = (e.clientX - r.left) * k - +sv.dataset.x0, y = (e.clientY - r.top) * k - +sv.dataset.top, n = D[tour.run].order.length;
      const j = Math.floor(x / cell), i = Math.floor(y / cell); if (i >= 0 && j >= 0 && i < n && j < n) { tour.cur = [i, j]; redraw(); say(); }
    };
    el.addEventListener("pointerdown", pick); el.addEventListener("pointermove", e => { if (e.pointerType === "mouse") pick(e); });
    el.addEventListener("keydown", e => {
      const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key]; if (!d) return; e.preventDefault();
      const n = D[tour.run].order.length; tour.cur = [Math.max(0, Math.min(n - 1, tour.cur[0] + d[0])), Math.max(0, Math.min(n - 1, tour.cur[1] + d[1]))]; redraw(); say();
    });
    document.querySelectorAll("#tournament .c-runs button").forEach(b => b.addEventListener("click", () => {
      tour.run = b.dataset.run; document.querySelectorAll("#tournament .c-runs button").forEach(x => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
      tour.cur = [D[tour.run].order.indexOf("Custom-Ensemble-Top5Models-q"), 0]; redraw(); say();
    }));
    tour.cur = [D.A.order.indexOf("Custom-Ensemble-Top5Models-q"), D.A.order.indexOf("Custom-Ensemble-Top4Models-q")]; redraw(); say();
  }

  // ================================================================ sheet 6: the team against the rule player, as 100 discs
  function drawTeam(w) {
    const mobile = w < 640, pad = 8, cell = Math.min(64, (w - 2 * pad) / 10), q = mobile ? 10 : 13, rad = mobile ? 8 : 10, lane = mobile ? 24 : 27;
    let s = PATTERNS;
    for (let i = 0; i < 100; i++) {
      const cx = pad + (i % 10) * cell + cell / 2, cy = Math.floor(i / 10) * cell + cell / 2, won = i < 56;
      s += won ? `<circle cx="${R(cx)}" cy="${R(cy)}" r="${R(cell * 0.4)}" class="fs" stroke="var(--ink)" stroke-width="2"/>` : `<circle cx="${R(cx)}" cy="${R(cy)}" r="${R(cell * 0.4)}" fill="url(#c4-stip)" stroke="var(--ink)" stroke-width="1.6"/>`;
    }
    let y = 10 * cell + 28;
    const say = (txt, n) => { const per = Math.floor((w - 2 * pad) / 8.4); const words = txt.split(" "); let ln = ""; for (const wd of words) { if ((ln + " " + wd).trim().length > per) { s += T(pad, y, ln); y += 19; ln = wd; } else ln = (ln + " " + wd).trim(); } s += T(pad, y, ln); y += 19; };
    say("100 games of the five-network team against the rule player, first tournament. Ochre: the 56 it won. Stippled: the 44 it drew or lost.");
    return svg(w, y + 4, s);
  }

  // ================================================================ start: everything draws at once, the live parts load when near
  const go = () => {
    initLive(); mount($("c-curve"), drawCurve); mount($("c-q"), drawQ); initMatrix(); mount($("c-team"), drawTeam);
  };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(go); else go();
})();
