"""Write the web login (user:hash) used by app.py. Usage: set_password.py <file>"""
import getpass
import os
import sys

from werkzeug.security import generate_password_hash


def main():
    if len(sys.argv) != 2:
        sys.exit("Gebruik: set_password.py <bestand>")
    user = input("Gebruikersnaam [admin]: ").strip() or "admin"
    if ":" in user:
        sys.exit("De gebruikersnaam mag geen ':' bevatten")
    password = getpass.getpass("Wachtwoord (minimaal 8 tekens): ")
    if len(password) < 8:
        sys.exit("Wachtwoord moet minimaal 8 tekens zijn")
    if password != getpass.getpass("Herhaal wachtwoord: "):
        sys.exit("Wachtwoorden komen niet overeen")
    old_umask = os.umask(0o077)
    try:
        with open(sys.argv[1], "w", encoding="utf-8") as handle:
            handle.write(f"{user}:{generate_password_hash(password)}\n")
    finally:
        os.umask(old_umask)
    print("Wachtwoord opgeslagen")


if __name__ == "__main__":
    main()
