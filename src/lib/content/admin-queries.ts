export async function runAdminQueryWithRetry<T>(
  operation: () => Promise<T>,
  operationName: string,
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw new Error(`D1 content query failed: ${operationName}`, {
      cause: error,
    });
  }
}
