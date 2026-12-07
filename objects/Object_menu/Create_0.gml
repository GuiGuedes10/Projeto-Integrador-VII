estado_atual = 0; 

cooldown = 0;
_timer = 10

menu_principal = ["Jogar", "Rodar testes", "Sair"];
if (file_exists(TEST_PROGRESS_FILE) || file_exists(TEST_PROGRESS_TEMP)) {
    menu_principal = ["Jogar", "Continuar testes", "Rodar testes do zero", "Sair"];
}
menu_personagens = ["Lutador (Melee)", "Atirador (Ranged)", "Voltar"];

opcoes = menu_principal; 
index_selecionado = 0;
espacamento = 60; 