from flask import Flask, render_template, request, redirect, url_for

app = Flask(__name__)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/signup', methods=['GET', 'POST'])
def signup():
    if request.method == 'POST':
        firstname = request.form.get('firstname')
        lastname = request.form.get('lastname')
        email = request.form.get('email')
        password = request.form.get('password')

        # In a real application, you would save this data to a database.
        # For this simple example, we'll just print it to the console.
        print(f"New User Signup: {firstname} {lastname} ({email})")

        return redirect(url_for('success'))

    return render_template('signup.html')

@app.route('/success')
def success():
    return "<h1>Success!</h1><p>You have successfully signed up.</p><a href='/'>Back to Home</a>"

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
