// Erros de negócio. A mensagem é uma chave de backendErrors (ERR_*) que o frontend traduz.
class AppError {
  public readonly message: string;
  public readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    this.message = message;
    this.statusCode = statusCode;
  }
}

export default AppError;
